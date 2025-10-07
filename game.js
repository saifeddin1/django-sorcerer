document.addEventListener('DOMContentLoaded', () => {
    const levels = [
        {
            title: 'Level 1: The N+1 Problem',
            description: 'The following view fetches all authors and their publishers. This results in a separate database query for each author (the N+1 problem). Use `select_related` to fetch the related `Publisher` in the initial query.',
            models: `class Publisher(models.Model):\n    name = models.CharField(max_length=300)\n\nclass Author(models.Model):\n    name = models.CharField(max_length=100)\n    publisher = models.ForeignKey(Publisher, on_delete=models.CASCADE)`,
            initial_query: `authors = Author.objects.all()\nfor author in authors:\n    print(author.publisher.name)`,
            solution_check: (query) => query.includes('select_related(\'publisher\')'),
            hint: 'Use `select_related` on the `Author` queryset to pre-fetch the `publisher` data.',
            points: 100
        },
        {
            title: 'Level 2: Many-to-Many Mayhem',
            description: 'This view retrieves all books and their genres, causing a new query for the genres of each book. Optimize this using `prefetch_related` to fetch all genres in a second query and link them efficiently.',
            models: `class Genre(models.Model):\n    name = models.CharField(max_length=50)\n\nclass Book(models.Model):\n    title = models.CharField(max_length=200)\n    genres = models.ManyToManyField(Genre)`,
            initial_query: `books = Book.objects.all()\nfor book in books:\n    print([genre.name for genre in book.genres.all()])`,
            solution_check: (query) => query.includes('prefetch_related(\'genres\')'),
            hint: 'For `ManyToManyField`, `prefetch_related` is the right tool. Apply it to the `Book` queryset.',
            points: 150
        },
        {
            title: 'Level 3: Unnecessary Data',
            description: 'This query retrieves all fields for every article, but only the `headline` and `publication_date` are used. Use `only` to fetch just these two required fields from the database.',
            models: `class Article(models.Model):\n    headline = models.CharField(max_length=255)\n    content = models.TextField()\n    publication_date = models.DateField()\n    author = models.ForeignKey('auth.User', on_delete=models.CASCADE)`,
            initial_query: `articles = Article.objects.all()\nfor article in articles:\n    print(f"{article.headline} - {article.publication_date}")`,
            solution_check: (query) => query.includes('.only(\'headline\', \'publication_date\')') || query.includes(".only('publication_date', 'headline')"),
            hint: 'The `.only()` method on a queryset takes the names of the fields you want to retrieve as arguments.',
            points: 120
        },
        {
            title: 'Level 4: The Prolific Author',
            description: 'We need to find out how many books each author has written. The current code loops and runs a `.count()` query for each author. Use `annotate` with `Count` to calculate this in a single database query. (Assume `Count` is imported from `django.db.models`).',
            models: `class Author(models.Model):\n    name = models.CharField(max_length=100)\n\nclass Book(models.Model):\n    title = models.CharField(max_length=200)\n    author = models.ForeignKey(Author, on_delete=models.CASCADE, related_name='books')`,
            initial_query: `authors = Author.objects.all()\nfor author in authors:\n    print(f"{author.name}: {author.books.count()} books")`,
            solution_check: (query) => query.includes('.annotate(') && (query.includes('Count(\'books\')') || query.includes('Count("books")')),
            hint: 'Import `Count` from `django.db.models` and use it within the `.annotate()` method. You can name the new field like so: `.annotate(num_books=Count(\'books\'))`.',
            points: 180
        },
        {
            title: 'Level 5: The Price War',
            description: 'We need to update all product prices to match their stock count. The current code pulls each object into Python to do the math. Use an `F()` expression to perform this update directly in the database. (Assume `F` is imported).',
            models: `class Product(models.Model):\n    name = models.CharField(max_length=100)\n    price = models.IntegerField()\n    stock = models.IntegerField()`,
            initial_query: `products = Product.objects.all()\nfor product in products:\n    product.price = product.stock\n    product.save()`,
            solution_check: (query) => query.includes('.update(price=F(\'stock\'))') || query.includes('.update(price = F(\'stock\'))'),
            hint: 'Import `F` from `django.db.models`. Use it with the `.update()` method to set the `price` field to the value of the `stock` field.',
            points: 200
        },
        {
            title: 'Level 6: The Latest Post',
            description: 'For each author, we want to show the headline of their most recent post. The current solution is very slow. Use `Subquery` to annotate each author with their latest post\'s headline. (Assume `Subquery` and `OuterRef` are imported).',
            models: `class Author(models.Model):\n    name = models.CharField(max_length=100)\n\nclass Post(models.Model):\n    headline = models.CharField(max_length=255)\n    pub_date = models.DateTimeField(auto_now_add=True)\n    author = models.ForeignKey(Author, on_delete=models.CASCADE)`,
            initial_query: `authors = Author.objects.all()\nfor author in authors:\n    latest_post = Post.objects.filter(author=author).latest('pub_date')\n    print(f"{author.name}: {latest_post.headline}")`,
            solution_check: (query) => query.includes('Subquery') && query.includes('OuterRef'),
            hint: 'Create a `Post` queryset that filters by `author=OuterRef(\'pk\')`, orders by date (`-pub_date`), and gets the first `headline`. Use this queryset inside a `Subquery` within an `annotate` call on the `Author` queryset.',
            points: 250
        }
    ];

    let currentLevelIndex = 0;
    let score = 0;
    let isHintUsedForCurrentLevel = false;

    // DOM Elements
    const levelTitle = document.getElementById('level-title');
    const levelDescription = document.getElementById('level-description');
    const modelsCode = document.getElementById('models-code');
    const runButton = document.getElementById('run-button');
    const hintButton = document.getElementById('hint-button');
    const hintText = document.getElementById('hint-text');
    const output = document.getElementById('output');
    const currentLevelDisplay = document.getElementById('current-level');
    const totalLevelsDisplay = document.getElementById('total-levels');
    const scoreDisplay = document.getElementById('score');

    const editor = CodeMirror.fromTextArea(document.getElementById('code-editor'), {
        mode: 'python',
        theme: 'dracula',
        lineNumbers: true,
        lineWrapping: true,
    });

    function loadLevel(levelIndex) {
        isHintUsedForCurrentLevel = false; // Reset hint status for the new level
        const level = levels[levelIndex];
        
        levelTitle.textContent = level.title;
        levelDescription.textContent = level.description;
        modelsCode.textContent = level.models;
        editor.setValue(level.initial_query);
        output.textContent = 'Awaiting your spell...';
        output.style.color = 'var(--text-color)';
        hintText.classList.add('hidden');
        hintText.textContent = level.hint;
        
        updateUI();
        currentLevelDisplay.textContent = levelIndex + 1;
    }
    
    function updateUI() {
        scoreDisplay.textContent = score;
        totalLevelsDisplay.textContent = levels.length;
    }

    runButton.addEventListener('click', () => {
        if (currentLevelIndex >= levels.length) return; // Game is over

        const userQuery = editor.getValue();
        const level = levels[currentLevelIndex];

        if (level.solution_check(userQuery)) {
            let pointsAwarded = level.points;
            if (isHintUsedForCurrentLevel) {
                pointsAwarded = Math.floor(pointsAwarded / 2);
            }
            score += pointsAwarded;
            
            output.textContent = `+${pointsAwarded} Points! Success! Your spell is optimized. Loading next challenge...`;
            output.style.color = 'var(--success-color)';
            
            updateUI();
            
            currentLevelIndex++;
            
            if (currentLevelIndex >= levels.length) {
                 setTimeout(() => {
                    output.textContent = `Congratulations! You have mastered all the spells! Final Score: ${score}`;
                    levelTitle.textContent = "You are a true Django Sorcerer!";
                 }, 2000);
                 return;
            }
            
            setTimeout(() => loadLevel(currentLevelIndex), 2000);
        } else {
            output.textContent = 'Spell fizzled... Your query is not as efficient as it could be. Try again!';
            output.style.color = 'var(--error-color)';
        }
    });

    hintButton.addEventListener('click', () => {
        if (currentLevelIndex >= levels.length) return;
        
        if (!isHintUsedForCurrentLevel) {
            isHintUsedForCurrentLevel = true;
            const level = levels[currentLevelIndex];
            const halvedPoints = Math.floor(level.points / 2);
            output.textContent = `Wisdom comes at a price! The reward for this level is now ${halvedPoints} points.`;
            output.style.color = 'var(--secondary-glow)';
        }
        
        hintText.classList.toggle('hidden');
    });

    // Initial Load
    loadLevel(currentLevelIndex);
});