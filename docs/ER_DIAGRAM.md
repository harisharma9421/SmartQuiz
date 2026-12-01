# QuizPulse — Entity Relationship Diagram

> **Phase:** Phase 1 — Architecture & Planning (`QP-003`)  
> **Companion Document:** [DATABASE_DESIGN.md](file:///h:/My%20projects/System%20Design/docs/DATABASE_DESIGN.md)

---

## 1. Core Identity, Quiz & Question Bank Relationships

```mermaid
erDiagram
    User ||--o{ RefreshToken : "holds"
    User ||--o{ PasswordResetToken : "requests"
    User ||--o{ Quiz : "creates"
    User ||--o{ QuestionBankItem : "owns"
    Category ||--o{ Quiz : "classifies"
    Category ||--o{ QuestionBankItem : "categorizes"
    Quiz ||--o{ Question : "contains"
    Question ||--o{ QuestionOption : "has"
    QuestionBankItem ||--o{ QuestionBankOption : "has"
    QuestionBankItem ||--o{ Question : "cloned_into"

    User {
        uuid id PK
        string email UK
        string username UK
        enum role
        enum status
        int totalXp
        int level
    }
    Quiz {
        uuid id PK
        uuid creatorId FK
        uuid categoryId FK
        string title
        string slug UK
        enum status
        enum difficulty
    }
    Question {
        uuid id PK
        uuid quizId FK
        uuid bankItemId FK
        enum type
        int points
        int orderIndex
    }
    QuestionOption {
        uuid id PK
        uuid questionId FK
        string label
        boolean isCorrect
    }
```

---

## 2. Self-Paced Quiz Engine & Live Multiplayer Relationships

```mermaid
erDiagram
    User ||--o{ Attempt : "takes"
    Quiz ||--o{ Attempt : "attempted_in"
    Attempt ||--o{ AttemptAnswer : "records"
    Question ||--o{ AttemptAnswer : "answered_in"

    Quiz ||--o{ LiveSession : "hosted_as"
    User ||--o{ LiveSession : "hosts"
    LiveSession ||--o{ SessionParticipant : "admits"
    User ||--o{ SessionParticipant : "joins_as"
    LiveSession ||--o{ SessionAnswer : "collects"
    SessionParticipant ||--o{ SessionAnswer : "submits"
    Question ||--o{ SessionAnswer : "answered_in"

    Attempt {
        uuid id PK
        uuid quizId FK
        uuid userId FK
        enum status
        int score
        datetime expiresAt
    }
    AttemptAnswer {
        uuid id PK
        uuid attemptId FK
        uuid questionId FK
        boolean isCorrect
        int pointsAwarded
    }
    LiveSession {
        uuid id PK
        uuid quizId FK
        uuid hostId FK
        string pinCode
        enum status
        int currentQuestionIndex
    }
    SessionParticipant {
        uuid id PK
        uuid sessionId FK
        uuid userId FK
        string nickname
        int score
        int rank
    }
    SessionAnswer {
        uuid id PK
        uuid sessionId FK
        uuid participantId FK
        uuid questionId FK
        int pointsAwarded
        int responseTimeMs
    }
```

---

## 3. Gamification, Notifications & Administration Relationships

```mermaid
erDiagram
    User ||--o{ XpTransaction : "earns"
    User ||--o| UserStreak : "tracks"
    User ||--o{ UserAchievement : "unlocks"
    Achievement ||--o{ UserAchievement : "awarded_via"
    User ||--o{ Notification : "receives"
    User ||--o{ ContentReport : "files_or_resolves"
    Quiz ||--o{ ContentReport : "reported_in"
    User ||--o{ AuditLog : "performs"

    XpTransaction {
        uuid id PK
        uuid userId FK
        enum sourceType
        string idempotencyKey UK
        int amount
    }
    Achievement {
        uuid id PK
        string code UK
        string name
        int xpReward
    }
    UserStreak {
        uuid id PK
        uuid userId UK
        int currentStreak
        int longestStreak
        date lastActivityDate
    }
    ContentReport {
        uuid id PK
        uuid reporterId FK
        enum targetType
        enum status
    }
    AuditLog {
        uuid id PK
        uuid actorId FK
        string action
        string entityType
    }
```
