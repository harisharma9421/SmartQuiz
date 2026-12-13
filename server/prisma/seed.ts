import 'dotenv/config';
import argon2 from 'argon2';
import { Difficulty, PrismaClient, QuestionType, QuizStatus } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedOption {
  label: string;
  isCorrect: boolean;
}

interface SeedQuestion {
  type: QuestionType;
  prompt: string;
  explanation: string;
  points: number;
  timeLimitSec?: number;
  options: SeedOption[];
}

interface SeedQuiz {
  categorySlug: string;
  title: string;
  slug: string;
  description: string;
  difficulty: Difficulty;
  status: QuizStatus;
  timeLimitSec: number;
  defaultQuestionTimeSec: number;
  passingScorePct: number;
  shuffleOptions: boolean;
  tags: string[];
  questions: SeedQuestion[];
}

const CURATED_QUIZZES: SeedQuiz[] = [
  {
    categorySlug: 'computer-science',
    title: 'Distributed Systems Fundamentals',
    slug: 'distributed-systems-fundamentals',
    description:
      'Master consensus protocols, idempotency, Redis vs PostgreSQL durability, and real-time architectures.',
    difficulty: 'MEDIUM',
    status: 'PUBLISHED',
    timeLimitSec: 600,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['distributed-systems', 'redis', 'consensus'],
    questions: [
      {
        type: 'MCQ',
        prompt:
          'In Raft consensus, what happens when a follower election timer expires without hearing from a leader?',
        explanation:
          'The follower increments its term, transitions to Candidate, votes for itself, and broadcasts RequestVote RPCs.',
        points: 100,
        options: [
          {
            label:
              'It increments its term, becomes Candidate, votes for itself, and sends RequestVote RPCs',
            isCorrect: true,
          },
          { label: 'It shuts down and deletes its WAL immediately', isCorrect: false },
          { label: 'It automatically promotes itself to Leader without quorum', isCorrect: false },
          { label: 'It enters permanent read-only mode until restarted', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt:
          'Correct quiz answers should never be included in client payloads prior to answer submission or question reveal.',
        explanation:
          'Server-authoritative quiz platforms strip isCorrect and explanation fields before submission to prevent network-tab cheating.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
      {
        type: 'MULTI_SELECT',
        prompt: 'Which responsibilities belong to Redis in QuizPulse? (Select all that apply)',
        explanation:
          'Redis handles ephemeral live room state, Socket.IO pub/sub, BullMQ queues, and sorted-set leaderboards, while permanent ledgers live in PostgreSQL.',
        points: 150,
        options: [
          { label: 'Live room state & countdown timers', isCorrect: true },
          { label: 'Socket.IO pub/sub adapter & BullMQ queues', isCorrect: true },
          { label: 'Live & weekly leaderboard sorted sets', isCorrect: true },
          { label: 'Primary permanent ACID source of truth for audit logs', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'computer-science',
    title: 'PostgreSQL Indexing & Backend Performance',
    slug: 'postgresql-indexing-and-backend-performance',
    description:
      'Deep-dive into composite B-Tree index ordering, query plans, connection pooling, and TypeScript API design.',
    difficulty: 'HARD',
    status: 'PUBLISHED',
    timeLimitSec: 720,
    defaultQuestionTimeSec: 45,
    passingScorePct: 65,
    shuffleOptions: true,
    tags: ['postgresql', 'indexes', 'performance', 'prisma'],
    questions: [
      {
        type: 'MCQ',
        prompt:
          'Which PostgreSQL B-Tree composite index best eliminates sorting for `WHERE userId = $1 ORDER BY startedAt DESC LIMIT 50`?',
        explanation:
          'Putting equality column `userId` first followed by `startedAt DESC` allows an index scan to stream the newest 50 rows directly in order.',
        points: 120,
        options: [
          { label: '(userId, startedAt DESC)', isCorrect: true },
          { label: '(startedAt ASC, userId)', isCorrect: false },
          { label: '(quizId, status, userId)', isCorrect: false },
          { label: 'A HASH index on startedAt alone', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt:
          'Why should list endpoints prefer explicit Prisma `select` projections over broad `include` on tables with large JSONB columns?',
        explanation:
          'Fetching large JSONB or UUID[] columns on list views increases disk I/O, network payload size, and serialization overhead.',
        points: 100,
        options: [
          { label: 'To avoid transferring heavy JSONB/array blobs that list UIs do not render', isCorrect: true },
          { label: 'Because Prisma `include` bypasses foreign key constraints', isCorrect: false },
          { label: 'Because `select` automatically disables SQL transactions', isCorrect: false },
          { label: 'Because `include` cannot be used with `orderBy`', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt:
          'In PostgreSQL, an index on `(userId, createdAt DESC)` can efficiently serve a global query filtering only `WHERE createdAt >= NOW() - INTERVAL \'7 days\'`.',
        explanation:
          'False. Because `userId` is the leading column, a range filter on `createdAt` alone typically cannot use that index efficiently without a dedicated `(createdAt DESC, userId)` index.',
        points: 100,
        options: [
          { label: 'True', isCorrect: false },
          { label: 'False', isCorrect: true },
        ],
      },
      {
        type: 'MULTI_SELECT',
        prompt: 'Which techniques keep XP and payment ledgers consistent under concurrent requests?',
        explanation:
          'Idempotency keys with UNIQUE constraints and ACID `$transaction` blocks prevent double-crediting on retries.',
        points: 150,
        options: [
          { label: 'Unique idempotency keys on ledger rows', isCorrect: true },
          { label: 'Wrapping state transitions inside atomic database transactions', isCorrect: true },
          { label: 'Conditional updates (`WHERE status = IN_PROGRESS`) before awarding points', isCorrect: true },
          { label: 'Trusting client-supplied XP totals in request bodies', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'computer-science',
    title: 'TypeScript Patterns & API Design (Draft)',
    slug: 'typescript-patterns-api-design-draft',
    description:
      'Starter draft ready for instructor customization in the Quiz Builder.',
    difficulty: 'EASY',
    status: 'DRAFT',
    timeLimitSec: 300,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: false,
    tags: ['typescript', 'zod', 'draft'],
    questions: [
      {
        type: 'MCQ',
        prompt: 'What is the main advantage of sharing Zod schemas across client and server?',
        explanation:
          'A single Zod schema guarantees runtime validation on the API and compile-time type safety in React forms.',
        points: 100,
        options: [
          { label: 'Single source of truth for runtime validation and TypeScript types', isCorrect: true },
          { label: 'It replaces PostgreSQL migrations automatically', isCorrect: false },
          { label: 'It encrypts localStorage tokens', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt: 'Using `strict: true` in `tsconfig.json` enables `noImplicitAny` and `strictNullChecks`.',
        explanation: 'TypeScript strict mode enables the full family of strict type-checking flags.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'stem-physics',
    title: 'Classical Mechanics & Thermodynamics',
    slug: 'classical-mechanics-and-thermodynamics',
    description:
      'Explore Newtonian dynamics, conservation laws, orbital mechanics, and entropy fundamentals.',
    difficulty: 'MEDIUM',
    status: 'PUBLISHED',
    timeLimitSec: 600,
    defaultQuestionTimeSec: 35,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['physics', 'mechanics', 'thermodynamics'],
    questions: [
      {
        type: 'MCQ',
        prompt:
          'A 4 kg object accelerates from rest at 3 m/s² for 5 seconds. What is its kinetic energy at t = 5 s?',
        explanation:
          'Final velocity v = a*t = 15 m/s. Kinetic energy KE = 0.5 * m * v² = 0.5 * 4 * 225 = 450 J.',
        points: 120,
        options: [
          { label: '450 J', isCorrect: true },
          { label: '225 J', isCorrect: false },
          { label: '60 J', isCorrect: false },
          { label: '900 J', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt:
          'In an elastic collision between two isolated bodies, both total linear momentum and total kinetic energy are conserved.',
        explanation: 'Elastic collisions conserve both momentum and kinetic energy.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt:
          'According to the Second Law of Thermodynamics, what happens to the total entropy of an isolated system during an irreversible process?',
        explanation: 'Irreversible processes strictly increase the entropy of an isolated system.',
        points: 100,
        options: [
          { label: 'It increases', isCorrect: true },
          { label: 'It decreases to zero', isCorrect: false },
          { label: 'It remains strictly constant', isCorrect: false },
          { label: 'It oscillates sinusoidally', isCorrect: false },
        ],
      },
      {
        type: 'MULTI_SELECT',
        prompt: 'Which physical quantities are vectors? (Select all that apply)',
        explanation: 'Momentum and acceleration have both magnitude and direction; speed and mass are scalars.',
        points: 120,
        options: [
          { label: 'Linear momentum', isCorrect: true },
          { label: 'Acceleration', isCorrect: true },
          { label: 'Speed', isCorrect: false },
          { label: 'Rest mass', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'stem-physics',
    title: 'Linear Algebra & Applied Calculus',
    slug: 'linear-algebra-and-applied-calculus',
    description:
      'Test your intuition on eigenvalues, determinants, gradients, and differential equations.',
    difficulty: 'HARD',
    status: 'PUBLISHED',
    timeLimitSec: 600,
    defaultQuestionTimeSec: 45,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['mathematics', 'linear-algebra', 'calculus'],
    questions: [
      {
        type: 'MCQ',
        prompt: 'If a 3×3 matrix A has determinant det(A) = 0, which statement MUST be true?',
        explanation: 'A zero determinant means the matrix is singular (non-invertible) and its columns are linearly dependent.',
        points: 120,
        options: [
          { label: 'A is singular and has at least one zero eigenvalue', isCorrect: true },
          { label: 'All entries of A must equal zero', isCorrect: false },
          { label: 'A is orthogonal', isCorrect: false },
          { label: 'The trace of A is strictly positive', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt: 'What does the gradient vector ∇f(x, y) point toward at any differentiable point?',
        explanation: 'The gradient points in the direction of steepest ascent of the scalar function f.',
        points: 100,
        options: [
          { label: 'The direction of steepest ascent of f', isCorrect: true },
          { label: 'A vector tangent to the level curve f(x, y) = c', isCorrect: false },
          { label: 'The global minimum of f', isCorrect: false },
          { label: 'Always along the x-axis', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt: 'Every real symmetric matrix has exclusively real eigenvalues.',
        explanation: 'By the Spectral Theorem, all eigenvalues of a real symmetric matrix are real.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'biology-medicine',
    title: 'Molecular Genetics & CRISPR Essentials',
    slug: 'molecular-genetics-and-crispr-essentials',
    description:
      'Review DNA replication, RNA transcription, protein translation, and CRISPR-Cas9 gene editing.',
    difficulty: 'MEDIUM',
    status: 'PUBLISHED',
    timeLimitSec: 540,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['genetics', 'crispr', 'molecular-biology'],
    questions: [
      {
        type: 'MCQ',
        prompt: 'Which enzyme synthesizes the new DNA strand during semiconservative replication?',
        explanation: 'DNA polymerase adds nucleotides in the 5′ to 3′ direction using the template strand.',
        points: 100,
        options: [
          { label: 'DNA polymerase', isCorrect: true },
          { label: 'RNA primase only', isCorrect: false },
          { label: 'Reverse transcriptase', isCorrect: false },
          { label: 'ATP synthase', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt: 'In CRISPR-Cas9 gene editing, what guides the Cas9 endonuclease to a specific DNA locus?',
        explanation: 'A single-guide RNA (sgRNA) hybridizes with the complementary target DNA sequence adjacent to a PAM motif.',
        points: 120,
        options: [
          { label: 'A complementary guide RNA (gRNA) next to a PAM sequence', isCorrect: true },
          { label: 'A ribosome binding site on mRNA', isCorrect: false },
          { label: 'Histone acetyltransferase', isCorrect: false },
          { label: 'Ubiquitin chains', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt: 'In eukaryotic cells, mRNA splicing removes introns before translation.',
        explanation: 'The spliceosome removes non-coding introns and joins exons prior to nuclear export.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
      {
        type: 'MULTI_SELECT',
        prompt: 'Which nitrogenous bases are found in RNA? (Select all that apply)',
        explanation: 'RNA contains Adenine, Uracil, Guanine, and Cytosine (Thymine is replaced by Uracil).',
        points: 120,
        options: [
          { label: 'Adenine (A)', isCorrect: true },
          { label: 'Uracil (U)', isCorrect: true },
          { label: 'Cytosine (C)', isCorrect: true },
          { label: 'Thymine (T)', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'biology-medicine',
    title: 'Human Cardiovascular Physiology',
    slug: 'human-cardiovascular-physiology',
    description:
      'Foundational clinical concepts covering cardiac conduction, gas exchange, and blood pressure regulation.',
    difficulty: 'EASY',
    status: 'PUBLISHED',
    timeLimitSec: 480,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['anatomy', 'cardiology', 'physiology'],
    questions: [
      {
        type: 'MCQ',
        prompt: 'Which structure acts as the natural pacemaker of a healthy human heart?',
        explanation: 'The sinoatrial (SA) node in the right atrium initiates each normal electrical impulse.',
        points: 100,
        options: [
          { label: 'Sinoatrial (SA) node', isCorrect: true },
          { label: 'Purkinje fibers', isCorrect: false },
          { label: 'Mitral valve', isCorrect: false },
          { label: 'Aortic arch', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt: 'Which blood vessel carries oxygenated blood from the lungs back to the left atrium?',
        explanation: 'Pulmonary veins return freshly oxygenated blood from the lungs to the left atrium.',
        points: 100,
        options: [
          { label: 'Pulmonary vein', isCorrect: true },
          { label: 'Pulmonary artery', isCorrect: false },
          { label: 'Superior vena cava', isCorrect: false },
          { label: 'Coronary sinus', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt: 'Systolic blood pressure reflects peak arterial pressure during ventricular contraction.',
        explanation: 'Systole is the contraction phase of the cardiac cycle.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'business-economics',
    title: 'Macroeconomics & Monetary Policy',
    slug: 'macroeconomics-and-monetary-policy',
    description:
      'Analyze inflation dynamics, central bank interest rate transmission, fiscal multipliers, and trade.',
    difficulty: 'MEDIUM',
    status: 'PUBLISHED',
    timeLimitSec: 540,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['economics', 'monetary-policy', 'finance'],
    questions: [
      {
        type: 'MCQ',
        prompt:
          'When a central bank raises its policy interest rate to combat inflation, what is the typical short-run effect on aggregate demand?',
        explanation:
          'Higher borrowing costs reduce business investment and household consumption, cooling aggregate demand.',
        points: 100,
        options: [
          { label: 'Aggregate demand slows as borrowing and investment become more expensive', isCorrect: true },
          { label: 'Aggregate demand doubles immediately', isCorrect: false },
          { label: 'Commercial bank reserve requirements drop to zero', isCorrect: false },
          { label: 'Fiscal tax revenues automatically fall to zero', isCorrect: false },
        ],
      },
      {
        type: 'MULTI_SELECT',
        prompt: 'Which components are included in the expenditure approach to GDP (Y = C + I + G + NX)?',
        explanation: 'GDP equals Consumption (C) + Investment (I) + Government Spending (G) + Net Exports (NX).',
        points: 120,
        options: [
          { label: 'Household consumption (C)', isCorrect: true },
          { label: 'Business fixed investment (I)', isCorrect: true },
          { label: 'Net exports (Exports minus Imports)', isCorrect: true },
          { label: 'Transfer payments such as unemployment benefits', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt:
          'Comparative advantage depends on having a lower opportunity cost rather than lower absolute production cost.',
        explanation:
          'Even if one country is more productive in every good, mutual gains from trade arise from differences in opportunity costs.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
    ],
  },
  {
    categorySlug: 'business-economics',
    title: 'SaaS Unit Economics & Growth Metrics',
    slug: 'saas-unit-economics-and-growth-metrics',
    description:
      'Evaluate LTV/CAC ratios, Net Revenue Retention (NRR), payback periods, and cohort retention.',
    difficulty: 'EASY',
    status: 'PUBLISHED',
    timeLimitSec: 480,
    defaultQuestionTimeSec: 30,
    passingScorePct: 60,
    shuffleOptions: true,
    tags: ['saas', 'product-analytics', 'metrics'],
    questions: [
      {
        type: 'MCQ',
        prompt:
          'If a SaaS product generates \$120 ARPA/month at 80% gross margin and 2% monthly logo churn, what is its estimated Customer Lifetime Value (LTV)?',
        explanation: 'LTV = (ARPA × Gross Margin) / Monthly Churn = ($120 × 0.80) / 0.02 = $96 / 0.02 = $4,800.',
        points: 120,
        options: [
          { label: '$4,800', isCorrect: true },
          { label: '$2,400', isCorrect: false },
          { label: '$6,000', isCorrect: false },
          { label: '$960', isCorrect: false },
        ],
      },
      {
        type: 'TRUE_FALSE',
        prompt:
          'Net Revenue Retention (NRR) above 100% indicates expansion revenue from existing customers exceeds churn and contraction.',
        explanation: 'NRR > 100% means the existing customer base grows even without adding new logos.',
        points: 100,
        options: [
          { label: 'True', isCorrect: true },
          { label: 'False', isCorrect: false },
        ],
      },
      {
        type: 'MCQ',
        prompt: 'What LTV:CAC ratio is widely considered a healthy benchmark for sustainable B2B SaaS growth?',
        explanation: 'A ratio around 3:1 or higher balances unit profitability with growth investment.',
        points: 100,
        options: [
          { label: '3:1 or higher', isCorrect: true },
          { label: '0.5:1', isCorrect: false },
          { label: '1:1', isCorrect: false },
          { label: '1:5', isCorrect: false },
        ],
      },
    ],
  },
];

interface SeedBankItem {
  categorySlug: string;
  type: QuestionType;
  difficulty: Difficulty;
  prompt: string;
  explanation: string;
  defaultPoints: number;
  defaultTimeLimitSec: number;
  tags: string[];
  options: SeedOption[];
}

const CURATED_BANK_ITEMS: SeedBankItem[] = [
  {
    categorySlug: 'computer-science',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    prompt: 'Which HTTP status code indicates a request succeeded and created a new resource?',
    explanation: '201 Created is returned after POST resource creation.',
    defaultPoints: 100,
    defaultTimeLimitSec: 25,
    tags: ['http', 'rest'],
    options: [
      { label: '201 Created', isCorrect: true },
      { label: '204 No Content', isCorrect: false },
      { label: '304 Not Modified', isCorrect: false },
      { label: '409 Conflict', isCorrect: false },
    ],
  },
  {
    categorySlug: 'computer-science',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    prompt: 'Argon2id is recommended over plain SHA-256 for storing user passwords.',
    explanation: 'Argon2id is memory-hard and salted, resisting GPU/ASIC brute-force attacks.',
    defaultPoints: 100,
    defaultTimeLimitSec: 20,
    tags: ['security', 'auth'],
    options: [
      { label: 'True', isCorrect: true },
      { label: 'False', isCorrect: false },
    ],
  },
  {
    categorySlug: 'stem-physics',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    prompt: 'What is the SI unit of magnetic flux?',
    explanation: 'Magnetic flux is measured in Webers (Wb), equal to T·m².',
    defaultPoints: 100,
    defaultTimeLimitSec: 30,
    tags: ['electromagnetism', 'units'],
    options: [
      { label: 'Weber (Wb)', isCorrect: true },
      { label: 'Tesla (T)', isCorrect: false },
      { label: 'Henry (H)', isCorrect: false },
      { label: 'Coulomb (C)', isCorrect: false },
    ],
  },
  {
    categorySlug: 'stem-physics',
    type: 'MULTI_SELECT',
    difficulty: 'HARD',
    prompt: 'Which statements hold for an invertible n×n matrix M?',
    explanation: 'Invertible matrices have non-zero determinant, full rank n, and trivial nullspace.',
    defaultPoints: 150,
    defaultTimeLimitSec: 40,
    tags: ['linear-algebra'],
    options: [
      { label: 'det(M) ≠ 0', isCorrect: true },
      { label: 'rank(M) = n', isCorrect: true },
      { label: 'Mx = 0 has only the trivial solution x = 0', isCorrect: true },
      { label: 'All eigenvalues are 0', isCorrect: false },
    ],
  },
  {
    categorySlug: 'biology-medicine',
    type: 'MCQ',
    difficulty: 'EASY',
    prompt: 'Which organelle generates most of the eukaryotic cell’s ATP via oxidative phosphorylation?',
    explanation: 'Mitochondria house the electron transport chain and ATP synthase.',
    defaultPoints: 100,
    defaultTimeLimitSec: 25,
    tags: ['cell-biology'],
    options: [
      { label: 'Mitochondrion', isCorrect: true },
      { label: 'Golgi apparatus', isCorrect: false },
      { label: 'Lysosome', isCorrect: false },
      { label: 'Peroxisome', isCorrect: false },
    ],
  },
  {
    categorySlug: 'biology-medicine',
    type: 'TRUE_FALSE',
    difficulty: 'MEDIUM',
    prompt: 'Antibiotics are effective against viral infections such as influenza.',
    explanation: 'Antibiotics target bacterial structures and pathways, not viruses.',
    defaultPoints: 100,
    defaultTimeLimitSec: 20,
    tags: ['pharmacology', 'microbiology'],
    options: [
      { label: 'True', isCorrect: false },
      { label: 'False', isCorrect: true },
    ],
  },
  {
    categorySlug: 'business-economics',
    type: 'MCQ',
    difficulty: 'MEDIUM',
    prompt: 'Which financial statement reports a company’s revenues and expenses over a fiscal period?',
    explanation: 'The Income Statement (P&L) summarizes revenues, costs, and net income across a period.',
    defaultPoints: 100,
    defaultTimeLimitSec: 30,
    tags: ['accounting', 'finance'],
    options: [
      { label: 'Income Statement', isCorrect: true },
      { label: 'Balance Sheet', isCorrect: false },
      { label: 'Statement of Shareholders’ Equity only', isCorrect: false },
      { label: 'Cap Table', isCorrect: false },
    ],
  },
  {
    categorySlug: 'business-economics',
    type: 'TRUE_FALSE',
    difficulty: 'EASY',
    prompt: 'Price elasticity of demand measures how sensitive quantity demanded is to a change in price.',
    explanation: 'PED = (% change in quantity demanded) / (% change in price).',
    defaultPoints: 100,
    defaultTimeLimitSec: 20,
    tags: ['microeconomics'],
    options: [
      { label: 'True', isCorrect: true },
      { label: 'False', isCorrect: false },
    ],
  },
];

function computeLevel(totalXp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, totalXp) / 100)) + 1);
}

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

  const categoryBySlug = new Map<string, { id: string; name: string }>();
  for (const cat of categories) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: cat,
    });
    categoryBySlug.set(cat.slug, { id: record.id, name: record.name });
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

  const studentProfiles = [
    {
      email: 'student@quizpulse.dev',
      username: 'alex_scholar',
      displayName: 'Alex Rivera',
      country: 'United States',
      age: 21,
      educationStatus: 'UNDERGRADUATE',
      gender: 'NON_BINARY',
      quote: 'The expert in anything was once a beginner.',
      bio: 'Computer science undergrad exploring distributed systems.',
    },
    {
      email: 'maya.chen@quizpulse.dev',
      username: 'maya_chen',
      displayName: 'Maya Chen',
      country: 'Canada',
      age: 23,
      educationStatus: 'POSTGRADUATE',
      gender: 'FEMALE',
      quote: 'First principles beat rote memorization.',
      bio: 'Computational physics & ML researcher.',
    },
    {
      email: 'liam.patel@quizpulse.dev',
      username: 'liam_patel',
      displayName: 'Liam Patel',
      country: 'India',
      age: 20,
      educationStatus: 'UNDERGRADUATE',
      gender: 'MALE',
      quote: 'Measure twice, optimize once.',
      bio: 'Database internals & fintech enthusiast.',
    },
    {
      email: 'priya.nair@quizpulse.dev',
      username: 'priya_nair',
      displayName: 'Priya Nair',
      country: 'Singapore',
      age: 24,
      educationStatus: 'WORKING_PROFESSIONAL',
      gender: 'FEMALE',
      quote: 'Curiosity compounds daily.',
      bio: 'Bioinformatics engineer & lifelong learner.',
    },
  ];

  const students = [];
  for (const sp of studentProfiles) {
    const user = await prisma.user.upsert({
      where: { email: sp.email },
      update: {},
      create: {
        ...sp,
        passwordHash: defaultPass,
        role: 'STUDENT',
        status: 'ACTIVE',
      },
    });
    students.push(user);
  }

  // Seed curated quizzes across all categories (idempotent by slug)
  const seededQuizzes = [];
  for (const quizSpec of CURATED_QUIZZES) {
    const cat = categoryBySlug.get(quizSpec.categorySlug);
    if (!cat) continue;

    let quiz = await prisma.quiz.findUnique({
      where: { slug: quizSpec.slug },
      include: { questions: { include: { options: { orderBy: { orderIndex: 'asc' } } }, orderBy: { orderIndex: 'asc' } } },
    });

    if (!quiz) {
      quiz = await prisma.quiz.create({
        data: {
          creatorId: instructor.id,
          categoryId: cat.id,
          title: quizSpec.title,
          slug: quizSpec.slug,
          description: quizSpec.description,
          difficulty: quizSpec.difficulty,
          status: quizSpec.status,
          isPublic: true,
          timeLimitSec: quizSpec.timeLimitSec,
          defaultQuestionTimeSec: quizSpec.defaultQuestionTimeSec,
          passingScorePct: quizSpec.passingScorePct,
          shuffleQuestions: false,
          shuffleOptions: quizSpec.shuffleOptions,
          showExplanations: true,
          tags: quizSpec.tags,
          publishedAt: quizSpec.status === 'PUBLISHED' ? new Date() : null,
          questions: {
            create: quizSpec.questions.map((q, qIdx) => ({
              type: q.type,
              prompt: q.prompt,
              explanation: q.explanation,
              points: q.points,
              timeLimitSec: q.timeLimitSec ?? quizSpec.defaultQuestionTimeSec,
              orderIndex: qIdx,
              options: {
                create: q.options.map((o, oIdx) => ({
                  label: o.label,
                  isCorrect: o.isCorrect,
                  orderIndex: oIdx,
                })),
              },
            })),
          },
        },
        include: { questions: { include: { options: { orderBy: { orderIndex: 'asc' } } }, orderBy: { orderIndex: 'asc' } } },
      });
    }
    if (quiz.status === 'PUBLISHED') {
      seededQuizzes.push(quiz);
    }
  }

  // Seed reusable Question Bank items for the instructor across all categories
  const existingBankPrompts = new Set(
    (
      await prisma.questionBankItem.findMany({
        where: { ownerId: instructor.id },
        select: { prompt: true },
      })
    ).map((b) => b.prompt),
  );

  let bankAdded = 0;
  for (const item of CURATED_BANK_ITEMS) {
    if (existingBankPrompts.has(item.prompt)) continue;
    const cat = categoryBySlug.get(item.categorySlug);
    if (!cat) continue;
    await prisma.questionBankItem.create({
      data: {
        ownerId: instructor.id,
        categoryId: cat.id,
        type: item.type,
        difficulty: item.difficulty,
        prompt: item.prompt,
        explanation: item.explanation,
        defaultPoints: item.defaultPoints,
        defaultTimeLimitSec: item.defaultTimeLimitSec,
        tags: item.tags,
        options: {
          create: item.options.map((o, idx) => ({
            label: o.label,
            isCorrect: o.isCorrect,
            orderIndex: idx,
          })),
        },
      },
    });
    bankAdded += 1;
  }

  // Seed sample attempts, answers, XP ledger & streaks for demo readiness (idempotent via idempotencyKey)
  const demoAttemptSpecs = [
    { studentIdx: 0, quizIdx: 0, correctPattern: [true, true, true], durationSec: 95, daysAgo: 1 },
    { studentIdx: 0, quizIdx: 3, correctPattern: [true, true, false, true], durationSec: 140, daysAgo: 2 },
    { studentIdx: 0, quizIdx: 5, correctPattern: [true, true, true, true], durationSec: 110, daysAgo: 0 },
    { studentIdx: 1, quizIdx: 0, correctPattern: [true, true, false], durationSec: 115, daysAgo: 1 },
    { studentIdx: 1, quizIdx: 2, correctPattern: [true, true, true, true], durationSec: 135, daysAgo: 2 },
    { studentIdx: 1, quizIdx: 4, correctPattern: [true, true, true], durationSec: 125, daysAgo: 3 },
    { studentIdx: 2, quizIdx: 0, correctPattern: [false, true, false], durationSec: 160, daysAgo: 1 },
    { studentIdx: 2, quizIdx: 1, correctPattern: [true, true, false, true], durationSec: 190, daysAgo: 2 },
    { studentIdx: 2, quizIdx: 6, correctPattern: [true, true, true], durationSec: 88, daysAgo: 0 },
    { studentIdx: 3, quizIdx: 0, correctPattern: [true, false, true], durationSec: 105, daysAgo: 3 },
    { studentIdx: 3, quizIdx: 4, correctPattern: [true, false, true], durationSec: 130, daysAgo: 1 },
    { studentIdx: 3, quizIdx: 7, correctPattern: [true, true, true], durationSec: 82, daysAgo: 0 },
  ];

  const firstQuizAch = await prisma.achievement.findUnique({ where: { code: 'FIRST_QUIZ' } });
  const perfectAch = await prisma.achievement.findUnique({ where: { code: 'PERFECT_SCORE' } });

  for (const spec of demoAttemptSpecs) {
    const stu = students[spec.studentIdx];
    const quiz = seededQuizzes[spec.quizIdx];
    if (!stu || !quiz || quiz.questions.length === 0) continue;

    const idempotencyKey = `seed:attempt:${stu.username}:${quiz.slug}`;
    const existingTx = await prisma.xpTransaction.findUnique({ where: { idempotencyKey } });
    if (existingTx) continue;

    const startedAt = new Date(Date.now() - spec.daysAgo * 24 * 60 * 60 * 1000 - spec.durationSec * 1000);
    const submittedAt = new Date(startedAt.getTime() + spec.durationSec * 1000);
    const maxScore = quiz.questions.reduce((s, q) => s + q.points, 0);

    let score = 0;
    let correctCount = 0;
    const answerCreates = quiz.questions.map((q, idx) => {
      const shouldBeCorrect = spec.correctPattern[idx] ?? true;
      const chosen = shouldBeCorrect
        ? q.options.filter((o) => o.isCorrect).map((o) => o.id)
        : q.options.filter((o) => !o.isCorrect).slice(0, 1).map((o) => o.id);
      if (shouldBeCorrect) {
        score += q.points;
        correctCount += 1;
      }
      return {
        questionId: q.id,
        selectedOptionIds: chosen,
        isCorrect: shouldBeCorrect,
        pointsAwarded: shouldBeCorrect ? q.points : 0,
        timeSpentSec: Math.max(8, Math.round(spec.durationSec / quiz.questions.length)),
        answeredAt: submittedAt,
      };
    });

    const totalQuestions = quiz.questions.length;
    const accuracyPct = Number(((correctCount / totalQuestions) * 100).toFixed(2));
    const scorePct = maxScore > 0 ? (score / maxScore) * 100 : 0;
    const passed = scorePct >= quiz.passingScorePct;
    const xpAwarded = 25 + correctCount * 15 + (passed ? 20 : 0);

    await prisma.$transaction(async (tx) => {
      const attempt = await tx.attempt.create({
        data: {
          quizId: quiz.id,
          userId: stu.id,
          status: 'SUBMITTED',
          questionOrder: quiz.questions.map((q) => q.id),
          optionOrders: {},
          score,
          maxScore,
          correctCount,
          totalQuestions,
          accuracyPct,
          passed,
          xpAwarded,
          startedAt,
          submittedAt,
          durationSec: spec.durationSec,
          answers: { create: answerCreates },
        },
      });

      await tx.xpTransaction.create({
        data: {
          userId: stu.id,
          sourceType: 'ATTEMPT_COMPLETION',
          sourceId: attempt.id,
          idempotencyKey,
          amount: xpAwarded,
          description: `Completed "${quiz.title}" (${correctCount}/${totalQuestions})`,
          createdAt: submittedAt,
        },
      });

      let extraXp = 0;
      if (firstQuizAch) {
        const achKey = `achievement:${stu.id}:${firstQuizAch.id}`;
        const hasAch = await tx.xpTransaction.findUnique({ where: { idempotencyKey: achKey } });
        if (!hasAch) {
          await tx.userAchievement.upsert({
            where: { userId_achievementId: { userId: stu.id, achievementId: firstQuizAch.id } },
            update: {},
            create: { userId: stu.id, achievementId: firstQuizAch.id },
          });
          await tx.xpTransaction.create({
            data: {
              userId: stu.id,
              sourceType: 'ACHIEVEMENT_BONUS',
              sourceId: firstQuizAch.id,
              idempotencyKey: achKey,
              amount: firstQuizAch.xpReward,
              description: `Unlocked badge: ${firstQuizAch.name}`,
              createdAt: submittedAt,
            },
          });
          extraXp += firstQuizAch.xpReward;
        }
      }
      if (perfectAch && accuracyPct === 100) {
        const achKey = `achievement:${stu.id}:${perfectAch.id}`;
        const hasAch = await tx.xpTransaction.findUnique({ where: { idempotencyKey: achKey } });
        if (!hasAch) {
          await tx.userAchievement.upsert({
            where: { userId_achievementId: { userId: stu.id, achievementId: perfectAch.id } },
            update: {},
            create: { userId: stu.id, achievementId: perfectAch.id },
          });
          await tx.xpTransaction.create({
            data: {
              userId: stu.id,
              sourceType: 'ACHIEVEMENT_BONUS',
              sourceId: perfectAch.id,
              idempotencyKey: achKey,
              amount: perfectAch.xpReward,
              description: `Unlocked badge: ${perfectAch.name}`,
              createdAt: submittedAt,
            },
          });
          extraXp += perfectAch.xpReward;
        }
      }

      const freshUser = await tx.user.findUniqueOrThrow({
        where: { id: stu.id },
        select: { totalXp: true },
      });
      const nextXp = freshUser.totalXp + xpAwarded + extraXp;
      await tx.user.update({
        where: { id: stu.id },
        data: { totalXp: nextXp, level: computeLevel(nextXp) },
      });

      await tx.userStreak.upsert({
        where: { userId: stu.id },
        update: { currentStreak: 3, longestStreak: 5, lastActivityDate: new Date() },
        create: { userId: stu.id, currentStreak: 3, longestStreak: 5, lastActivityDate: new Date() },
      });
    });
  }

  const superAdminEmail = process.env.SUPER_ADMIN_EMAIL?.trim();
  const superAdminPassword = process.env.SUPER_ADMIN_PASSWORD?.trim();
  if (superAdminEmail && superAdminPassword) {
    const superAdminHash = await argon2.hash(superAdminPassword, { type: argon2.argon2id });
    await prisma.user.upsert({
      where: { email: superAdminEmail },
      update: { passwordHash: superAdminHash, role: 'SUPER_ADMIN', status: 'ACTIVE' },
      create: {
        email: superAdminEmail,
        username: 'superadmin',
        displayName: 'Super Admin',
        passwordHash: superAdminHash,
        role: 'SUPER_ADMIN',
        status: 'ACTIVE',
      },
    });
  }

  console.log('Seeded QuizPulse demo-ready dataset:', {
    admin: admin.email,
    instructor: instructor.email,
    students: students.map((s) => s.email),
    categories: categories.length,
    curatedQuizzes: CURATED_QUIZZES.length,
    bankItemsAdded: bankAdded,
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
