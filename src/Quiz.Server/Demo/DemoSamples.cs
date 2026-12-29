namespace Quiz.Server.Demo;

/// <summary>Demo-only: the quizzes every demo library starts with.</summary>
internal static class DemoSamples
{
    public static void AddTo(ServerDbContext db, Guid libraryId, DateTimeOffset now)
    {
        var samples = new (string Title, QuestionContent[] Questions)[]
        {
            ("Around the world", [
                new("Which is the largest ocean on Earth?", ["Atlantic", "Indian", "Pacific", "Arctic"], 2, 20),
                new("Which country has the most people?", ["India", "China", "United States", "Indonesia"], 0, 20),
                new("Mount Kilimanjaro is in which country?", ["Kenya", "Uganda", "Ethiopia", "Tanzania"], 3, 20),
                new("Which river flows through Budapest?", ["Rhine", "Danube", "Vistula", "Elbe"], 1, 20),
                new("What is the capital of Australia?", ["Sydney", "Melbourne", "Canberra", "Perth"], 2, 15),
                new("The Atacama, one of the driest places on Earth, is a desert in…", ["South America", "Africa", "Asia", "Australia"], 0, 20),
            ]),
            ("Science basics", [
                new("What gas do plants take in from the air?", ["Oxygen", "Carbon dioxide", "Nitrogen", "Helium"], 1, 15),
                new("How many bones does an adult human have?", ["106", "206", "306", "406"], 1, 20),
                new("Water boils at sea level at…", ["90 °C", "100 °C", "110 °C", "120 °C"], 1, 15),
                new("Which planet is closest to the Sun?", ["Venus", "Earth", "Mercury", "Mars"], 2, 15),
                new("Sound travels fastest through…", ["Air", "Water", "Steel", "A vacuum"], 2, 20),
            ]),
            ("Team warm-up", [
                new("Coffee or tea: which is drunk more around the world?", ["Coffee", "Tea"], 1, 10),
                new("How many minutes are in a day?", ["1,240", "1,440", "1,640", "1,840"], 1, 15),
                new("Which of these is not a programming language?", ["Python", "Rust", "Gopher", "Kotlin"], 2, 15),
                new("A group of owls is called a…", ["Parliament", "Council", "Senate", "Court"], 0, 15),
            ]),
        };

        var i = 0;
        foreach (var (title, questions) in samples)
        {
            db.Quizzes.Add(new QuizRecord
            {
                Id = Guid.CreateVersion7(),
                LibraryId = libraryId,
                Title = title,
                Questions = questions,
                CreatedAt = now,
                // Newest first in the list, in this order.
                UpdatedAt = now.AddSeconds(-i++),
            });
        }
    }
}
