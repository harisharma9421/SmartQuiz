import 'dotenv/config';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function seed() {
  const categories = [
    {
      name: 'Computer Science',
      slug: 'computer-science',
      description: 'Systems, algorithms, databases, and full-stack engineering',
      icon: 'Cpu',
      colorHex: '#6366F1',
    },
    {
      name: 'STEM & Physics',
      slug: 'stem-physics',
      description: 'Mathematics, physics, chemistry, and engineering foundations',
      icon: 'Atom',
      colorHex: '#06B6D4',
    },
    {
      name: 'Biology & Medicine',
      slug: 'biology-medicine',
      description: 'Cellular biology, anatomy, pharmacology, and life sciences',
      icon: 'Dna',
      colorHex: '#10B981',
    },
    {
      name: 'Business & Economics',
      slug: 'business-economics',
      description: 'Macroeconomics, finance, product strategy, and analytics',
      icon: 'TrendingUp',
      colorHex: '#F59E0B',
    },
  ];

  for (const cat of categories) {
    await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
  }

  const achievements = [
    {
      code: 'FIRST_QUIZ',
      name: 'First Spark',
      description: 'Complete your first QuizPulse quiz attempt',
      icon: 'Zap',
      xpReward: 50,
      criteria: { type: 'ATTEMPTS_COMPLETED', threshold: 1 },
    },
    {
      code: 'PERFECT_SCORE',
      name: 'Precision Scholar',
      description: 'Achieve 100% accuracy on a published quiz',
      icon: 'Target',
      xpReward: 100,
      criteria: { type: 'ACCURACY_PCT', threshold: 100 },
    },
    {
      code: 'STREAK_3',
      name: 'Three-Day Momentum',
      description: 'Maintain a 3-day daily learning streak',
      icon: 'Flame',
      xpReward: 75,
      criteria: { type: 'STREAK_DAYS', threshold: 3 },
    },
    {
      code: 'STREAK_7',
      name: 'Weekly Ignition',
      description: 'Maintain a 7-day daily learning streak',
      icon: 'Award',
      xpReward: 150,
      criteria: { type: 'STREAK_DAYS', threshold: 7 },
    },
    {
      code: 'LIVE_PODIUM',
      name: 'Arena Champion',
      description: 'Finish in the top 3 of a live multiplayer room',
      icon: 'Trophy',
      xpReward: 120,
      criteria: { type: 'LIVE_TOP_RANK', threshold: 3 },
    },
  ];

  for (const ach of achievements) {
    await prisma.achievement.upsert({
      where: { code: ach.code },
      update: ach,
      create: ach,
    });
  }

  const defaultPass = await argon2.hash('QuizPulse!2026', { type: argon2.argon2id });

  const admin = await prisma.user.upsert({
    where: { email: 'admin@quizpulse.dev' },
    update: {},
    create: {
      email: 'admin@quizpulse.dev',
      username: 'quizpulse_admin',
      displayName: 'Platform Admin',
      passwordHash: defaultPass,
      role: 'ADMIN',
      status: 'ACTIVE',
    },
  });

  const instructor = await prisma.user.upsert({
    where: { email: 'instructor@quizpulse.dev' },
    update: {},
    create: {
      email: 'instructor@quizpulse.dev',
      username: 'prof_henderson',
      displayName: 'Prof. Elena Henderson',
      passwordHash: defaultPass,
      role: 'INSTRUCTOR',
      status: 'ACTIVE',
      country: 'United Kingdom',
      educationStatus: 'EDUCATOR',
      gender: 'FEMALE',
      quote: 'Clarity is the hallmark of deep systems mastery.',
      bio: 'Distributed systems & TypeScript curriculum designer.',
    },
  });

  const student = await prisma.user.upsert({
    where: { email: 'student@quizpulse.dev' },
    update: {},
    create: {
      email: 'student@quizpulse.dev',
      username: 'alex_scholar',
      displayName: 'Alex Rivera',
      passwordHash: defaultPass,
      role: 'STUDENT',
      status: 'ACTIVE',
      country: 'United States',
      age: 21,
      educationStatus: 'UNDERGRADUATE',
      gender: 'NON_BINARY',
      quote: 'The expert in anything was once a beginner.',
      bio: 'Computer science undergrad exploring distributed systems.',
    },
  });

  const csCategory = await prisma.category.findUniqueOrThrow({
    where: { slug: 'computer-science' },
  });

  const existingQuiz = await prisma.quiz.findUnique({
    where: { slug: 'distributed-systems-fundamentals' },
  });

  if (!existingQuiz) {
    await prisma.quiz.create({
      data: {
        creatorId: instructor.id,
        categoryId: csCategory.id,
        title: 'Distributed Systems Fundamentals',
        slug: 'distributed-systems-fundamentals',
        description:
          'Master consensus protocols, idempotency, Redis vs PostgreSQL durability, and real-time architectures.',
        difficulty: 'MEDIUM',
        status: 'PUBLISHED',
        isPublic: true,
        timeLimitSec: 600,
        defaultQuestionTimeSec: 30,
        passingScorePct: 60,
        shuffleQuestions: false,
        shuffleOptions: true,
        showExplanations: true,
        tags: ['distributed-systems', 'redis', 'consensus'],
        publishedAt: new Date(),
        questions: {
          create: [
            {
              type: 'MCQ',
              prompt:
                'In Raft consensus, what happens when a follower election timer expires without hearing from a leader?',
              explanation:
                'The follower increments its term, transitions to Candidate, votes for itself, and broadcasts RequestVote RPCs.',
              points: 100,
              orderIndex: 0,
              options: {
                create: [
                  {
                    label: 'It increments its term, becomes Candidate, votes for itself, and sends RequestVote RPCs',
                    isCorrect: true,
                    orderIndex: 0,
                  },
                  {
                    label: 'It shuts down and deletes its WAL immediately',
                    isCorrect: false,
                    orderIndex: 1,
                  },
                  {
                    label: 'It automatically promotes itself to Leader without quorum',
                    isCorrect: false,
                    orderIndex: 2,
                  },
                  {
                    label: 'It enters permanent read-only mode until restarted',
                    isCorrect: false,
                    orderIndex: 3,
                  },
                ],
              },
            },
            {
              type: 'TRUE_FALSE',
              prompt:
                'Correct quiz answers should never be included in client payloads prior to answer submission or question reveal.',
              explanation:
                'Server-authoritative quiz platforms strip isCorrect and explanation fields before submission to prevent network-tab cheating.',
              points: 100,
              orderIndex: 1,
              options: {
                create: [
                  { label: 'True', isCorrect: true, orderIndex: 0 },
                  { label: 'False', isCorrect: false, orderIndex: 1 },
                ],
              },
            },
            {
              type: 'MULTI_SELECT',
              prompt: 'Which responsibilities belong to Redis in QuizPulse? (Select all that apply)',
              explanation:
                'Redis handles ephemeral live room state, Socket.IO pub/sub, BullMQ queues, and sorted-set leaderboards, while permanent ledgers live in PostgreSQL.',
              points: 150,
              orderIndex: 2,
              options: {
                create: [
                  { label: 'Live room state & countdown timers', isCorrect: true, orderIndex: 0 },
                  { label: 'Socket.IO pub/sub adapter & BullMQ queues', isCorrect: true, orderIndex: 1 },
                  { label: 'Live & weekly leaderboard sorted sets', isCorrect: true, orderIndex: 2 },
                  { label: 'Primary permanent ACID source of truth for audit logs', isCorrect: false, orderIndex: 3 },
                ],
              },
            },
          ],
        },
      },
    });
  }

  console.log('Seeded QuizPulse baseline:', {
    admin: admin.email,
    instructor: instructor.email,
    student: student.email,
  });
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
