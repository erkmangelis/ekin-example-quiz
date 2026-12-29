using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;

namespace Quiz.Server.Data;

/// <summary>
/// What outlives a room: chat lines and results of finished rounds. Rooms never wait on it; the
/// <see cref="RoomArchive"/> writes in the background. Add a migration after changing it:
/// <c>dotnet ef migrations add &lt;Name&gt; --project src/Quiz.Server --output-dir Data/Migrations</c>.
/// </summary>
internal sealed class ServerDbContext(DbContextOptions<ServerDbContext> options) : DbContext(options)
{
    public DbSet<ChatRecord> ChatMessages => Set<ChatRecord>();

    public DbSet<ResultRecord> RoundResults => Set<ResultRecord>();

    public DbSet<LibraryRecord> Libraries => Set<LibraryRecord>();

    public DbSet<QuizRecord> Quizzes => Set<QuizRecord>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<ChatRecord>(chat =>
        {
            chat.ToTable("chat_messages");
            chat.Property(c => c.Room).HasMaxLength(32);
            chat.Property(c => c.SenderId).HasMaxLength(32);
            chat.Property(c => c.SenderName).HasMaxLength(32);
            chat.Property(c => c.UserId).HasMaxLength(256);
            chat.Property(c => c.Text).HasMaxLength(10_000);
            // The newest lines of one room: what a joining member gets, and what clean-up walks.
            chat.HasIndex(c => new { c.Room, c.SentAt });
            chat.HasIndex(c => c.SentAt);
        });
        modelBuilder.Entity<ResultRecord>(result =>
        {
            result.ToTable("round_results");
            result.Property(r => r.Room).HasMaxLength(32);
            result.Property(r => r.Result).HasColumnType("jsonb");
            result.HasIndex(r => new { r.Room, r.EndedAt });
        });
        modelBuilder.Entity<LibraryRecord>(library =>
        {
            library.ToTable("libraries");
            library.Property(l => l.KeyHash).HasMaxLength(32);
            library.HasIndex(l => l.KeyHash).IsUnique();
            library.HasIndex(l => l.ExpiresAt);
        });
        modelBuilder.Entity<QuizRecord>(quiz =>
        {
            quiz.ToTable("quizzes");
            quiz.Property(q => q.Title).HasMaxLength(100);
            quiz.Property(q => q.Questions)
                .HasColumnType("jsonb")
                .HasConversion(
                    questions => JsonSerializer.Serialize(questions, QuizJson.Default.QuestionContentArray),
                    json => JsonSerializer.Deserialize(json, QuizJson.Default.QuestionContentArray) ?? Array.Empty<QuestionContent>(),
                    new ValueComparer<QuestionContent[]>(
                        (a, b) => JsonSerializer.Serialize(a, QuizJson.Default.QuestionContentArray) == JsonSerializer.Serialize(b, QuizJson.Default.QuestionContentArray),
                        questions => JsonSerializer.Serialize(questions, QuizJson.Default.QuestionContentArray).GetHashCode(StringComparison.Ordinal),
                        questions => questions.ToArray()));
            quiz.HasOne<LibraryRecord>().WithMany().HasForeignKey(q => q.LibraryId).OnDelete(DeleteBehavior.Cascade);
            quiz.HasIndex(q => new { q.LibraryId, q.UpdatedAt });
        });
    }
}

/// <summary>One chat line as it was sent. <c>UserId</c> is the token's subject with --auth token, else null.</summary>
internal sealed class ChatRecord
{
    public long Id { get; set; }

    public required string Room { get; set; }

    public required string SenderId { get; set; }

    public required string SenderName { get; set; }

    public string? UserId { get; set; }

    public required string Text { get; set; }

    public DateTimeOffset SentAt { get; set; }
}

/// <summary>What a game reported when a round ended (<see cref="IRoomGame.TakeResult"/>), as JSON.</summary>
internal sealed class ResultRecord
{
    public long Id { get; set; }

    public required string Room { get; set; }

    public required JsonDocument Result { get; set; }

    public DateTimeOffset EndedAt { get; set; }
}

/// <summary>
/// A host's library of quizzes. Hosts have no accounts here: the library belongs to whoever holds
/// its key, and only the key's SHA-256 is stored. <c>ExpiresAt</c> is set only for demo visits.
/// </summary>
internal sealed class LibraryRecord
{
    public Guid Id { get; set; }

    public required byte[] KeyHash { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset? ExpiresAt { get; set; }
}

/// <summary>A quiz in a library. The questions are one JSON document: they are always read and written together.</summary>
internal sealed class QuizRecord
{
    public Guid Id { get; set; }

    public Guid LibraryId { get; set; }

    public required string Title { get; set; }

    public required QuestionContent[] Questions { get; set; }

    public DateTimeOffset CreatedAt { get; set; }

    public DateTimeOffset UpdatedAt { get; set; }
}
