/**
 * Seed de datos de ejemplo (API-027).
 *
 * Uso:   npm run db:seed
 *
 * - Es idempotente: usa upsert con IDs fijos, así que correrlo dos veces
 *   deja los mismos datos (no crea duplicados).
 * - No corre con NODE_ENV=production, salvo que se pase --allow-production.
 * - La contraseña del usuario de ejemplo se lee de SEED_USER_PASSWORD.
 *   Si no existe, se genera una al azar y se muestra una sola vez,
 *   cuando el usuario se crea.
 *
 * Pendiente (Part of #81):
 * - Usuario admin: espera a API-026 (roles USER y ADMIN).
 * - Problems, tags y test cases: esperan a API-029.
 */
import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import bcrypt from 'bcrypt';
import { Prisma, PrismaClient } from '@prisma/client';

// Se crea en main(), después de revisar NODE_ENV, para que la protección
// de producción funcione aunque Prisma no esté listo.
let prisma: PrismaClient;

const SALT_ROUNDS = 10;

// ---------------------------------------------------------------------------
// Protección para producción
// ---------------------------------------------------------------------------
const assertNotProduction = (): void => {
  const isProduction = process.env.NODE_ENV === 'production';
  const allowed = process.argv.includes('--allow-production');

  if (isProduction && !allowed) {
    console.error(
      'Seed cancelado: NODE_ENV=production. ' +
        'Si de verdad quieres correrlo, usa: npm run db:seed -- --allow-production'
    );
    process.exit(1);
  }
};

// ---------------------------------------------------------------------------
// Datos fijos (IDs fijos para que upsert no duplique nada)
// ---------------------------------------------------------------------------
const USER = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Usuario Demo',
  email: 'demo@leetcode.local',
};

const COMPANIES = [
  { id: '00000000-0000-4000-8000-000000000101', name: 'TechNova' },
  { id: '00000000-0000-4000-8000-000000000102', name: 'Andes Software' },
  { id: '00000000-0000-4000-8000-000000000103', name: 'DataPeak' },
];

const COURSES = [
  {
    id: '00000000-0000-4000-8000-000000000201',
    title: 'Fundamentos de programación',
    description: 'Variables, condicionales, bucles y funciones.',
    numberOfLessons: 10,
  },
  {
    id: '00000000-0000-4000-8000-000000000202',
    title: 'Estructuras de datos',
    description: 'Arreglos, listas enlazadas, pilas, colas y hash maps.',
    numberOfLessons: 12,
  },
  {
    id: '00000000-0000-4000-8000-000000000203',
    title: 'Algoritmos de búsqueda y ordenamiento',
    description: 'Búsqueda binaria, merge sort, quick sort y su complejidad.',
    numberOfLessons: 8,
  },
  {
    id: '00000000-0000-4000-8000-000000000204',
    title: 'Programación dinámica',
    description: 'Memoización, tabulación y problemas clásicos.',
    numberOfLessons: 9,
  },
  {
    id: '00000000-0000-4000-8000-000000000205',
    title: 'Grafos',
    description: 'BFS, DFS, caminos mínimos y árboles de expansión.',
    numberOfLessons: 11,
  },
];

type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';

interface SeedQuestion {
  id: string;
  type: 'MCQ' | 'PROGRAMMING';
  text: string;
  difficulty: Difficulty;
  points: number;
  order: number;
  options?: Prisma.InputJsonValue;
  correctAnswer?: Prisma.InputJsonValue;
  programmingData?: Prisma.InputJsonValue;
}

interface SeedTest {
  id: string;
  name: string;
  description: string;
  companyId: string;
  difficulty: Difficulty;
  duration: number;
  questions: SeedQuestion[];
}

const TESTS: SeedTest[] = [
  {
    id: '00000000-0000-4000-8000-000000000301',
    name: 'Prueba técnica TechNova - Nivel inicial',
    description: 'Conceptos básicos de programación y un ejercicio corto.',
    companyId: '00000000-0000-4000-8000-000000000101',
    difficulty: 'EASY',
    duration: 30,
    questions: [
      {
        id: '00000000-0000-4000-8000-000000000401',
        type: 'MCQ',
        text: '¿Cuál es la complejidad de buscar un elemento en un arreglo no ordenado?',
        difficulty: 'EASY',
        points: 1,
        order: 1,
        options: [
          { id: 'A', text: 'O(1)' },
          { id: 'B', text: 'O(log n)' },
          { id: 'C', text: 'O(n)' },
          { id: 'D', text: 'O(n²)' },
        ],
        correctAnswer: ['C'],
      },
      {
        id: '00000000-0000-4000-8000-000000000402',
        type: 'MCQ',
        text: '¿Qué estructura sigue el principio LIFO?',
        difficulty: 'EASY',
        points: 1,
        order: 2,
        options: [
          { id: 'A', text: 'Cola' },
          { id: 'B', text: 'Pila' },
          { id: 'C', text: 'Árbol' },
          { id: 'D', text: 'Grafo' },
        ],
        correctAnswer: ['B'],
      },
      {
        id: '00000000-0000-4000-8000-000000000403',
        type: 'PROGRAMMING',
        text: 'Escribe una función que reciba dos números y devuelva su suma.',
        difficulty: 'EASY',
        points: 3,
        order: 3,
        programmingData: {
          starterCode: 'function sum(a, b) {\n  // tu código aquí\n}\n',
          testCases: [
            {
              input: '2 3',
              expectedOutput: '5',
              explanation: '2 + 3 = 5',
              isExample: true,
            },
            {
              input: '-4 10',
              expectedOutput: '6',
              explanation: null,
              isExample: false,
            },
          ],
        },
      },
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000302',
    name: 'Prueba técnica Andes Software - Estructuras de datos',
    description: 'Preguntas sobre estructuras de datos y un ejercicio de cadenas.',
    companyId: '00000000-0000-4000-8000-000000000102',
    difficulty: 'MEDIUM',
    duration: 45,
    questions: [
      {
        id: '00000000-0000-4000-8000-000000000411',
        type: 'MCQ',
        text: '¿Cuál es el costo promedio de buscar una clave en un hash map?',
        difficulty: 'MEDIUM',
        points: 2,
        order: 1,
        options: [
          { id: 'A', text: 'O(1)' },
          { id: 'B', text: 'O(n)' },
          { id: 'C', text: 'O(log n)' },
          { id: 'D', text: 'O(n log n)' },
        ],
        correctAnswer: ['A'],
      },
      {
        id: '00000000-0000-4000-8000-000000000412',
        type: 'MCQ',
        text: '¿Qué estructura conviene para un recorrido BFS?',
        difficulty: 'MEDIUM',
        points: 2,
        order: 2,
        options: [
          { id: 'A', text: 'Pila' },
          { id: 'B', text: 'Cola' },
          { id: 'C', text: 'Montículo' },
          { id: 'D', text: 'Lista doblemente enlazada' },
        ],
        correctAnswer: ['B'],
      },
      {
        id: '00000000-0000-4000-8000-000000000413',
        type: 'PROGRAMMING',
        text: 'Escribe una función que indique si una cadena es palíndromo.',
        difficulty: 'MEDIUM',
        points: 4,
        order: 3,
        programmingData: {
          starterCode: 'function isPalindrome(s) {\n  // tu código aquí\n}\n',
          testCases: [
            {
              input: 'anilina',
              expectedOutput: 'true',
              explanation: 'Se lee igual al revés.',
              isExample: true,
            },
            {
              input: 'potosi',
              expectedOutput: 'false',
              explanation: null,
              isExample: false,
            },
          ],
        },
      },
    ],
  },
  {
    id: '00000000-0000-4000-8000-000000000303',
    name: 'Prueba técnica DataPeak - Algoritmos',
    description: 'Algoritmos de ordenamiento y búsqueda.',
    companyId: '00000000-0000-4000-8000-000000000103',
    difficulty: 'HARD',
    duration: 60,
    questions: [
      {
        id: '00000000-0000-4000-8000-000000000421',
        type: 'MCQ',
        text: '¿Cuál es la complejidad de merge sort en el peor caso?',
        difficulty: 'HARD',
        points: 2,
        order: 1,
        options: [
          { id: 'A', text: 'O(n)' },
          { id: 'B', text: 'O(n²)' },
          { id: 'C', text: 'O(n log n)' },
          { id: 'D', text: 'O(log n)' },
        ],
        correctAnswer: ['C'],
      },
      {
        id: '00000000-0000-4000-8000-000000000422',
        type: 'MCQ',
        text: '¿Qué requisito tiene la búsqueda binaria?',
        difficulty: 'HARD',
        points: 2,
        order: 2,
        options: [
          { id: 'A', text: 'Que el arreglo esté ordenado' },
          { id: 'B', text: 'Que no haya números negativos' },
          { id: 'C', text: 'Que el arreglo tenga tamaño par' },
          { id: 'D', text: 'Ninguno' },
        ],
        correctAnswer: ['A'],
      },
      {
        id: '00000000-0000-4000-8000-000000000423',
        type: 'PROGRAMMING',
        text: 'Escribe una búsqueda binaria que devuelva el índice del objetivo o -1.',
        difficulty: 'HARD',
        points: 5,
        order: 3,
        programmingData: {
          starterCode:
            'function binarySearch(nums, target) {\n  // tu código aquí\n}\n',
          testCases: [
            {
              input: '[1,3,5,7,9] 7',
              expectedOutput: '3',
              explanation: 'El 7 está en la posición 3.',
              isExample: true,
            },
            {
              input: '[2,4,6] 5',
              expectedOutput: '-1',
              explanation: null,
              isExample: false,
            },
          ],
        },
      },
    ],
  },
];

// ---------------------------------------------------------------------------
// Funciones de seed
// ---------------------------------------------------------------------------
const seedUser = async (): Promise<void> => {
  const existing = await prisma.user.findUnique({
    where: { email: USER.email },
  });

  if (existing) {
    console.log(`Usuario ${USER.email} ya existe, no se modifica.`);
    return;
  }

  const fromEnv = process.env.SEED_USER_PASSWORD;
  const password = fromEnv ?? randomBytes(9).toString('base64url');
  const hashed = await bcrypt.hash(password, SALT_ROUNDS);

  await prisma.user.create({
    data: { ...USER, password: hashed },
  });

  console.log(`Usuario creado: ${USER.email}`);
  if (!fromEnv) {
    console.log(`  Contraseña generada (se muestra solo esta vez): ${password}`);
  }
};

const seedCompanies = async (): Promise<void> => {
  for (const company of COMPANIES) {
    await prisma.company.upsert({
      where: { id: company.id },
      update: { name: company.name },
      create: company,
    });
  }
  console.log(`Empresas: ${COMPANIES.length}`);
};

const seedCourses = async (): Promise<void> => {
  for (const course of COURSES) {
    const { id, ...data } = course;
    await prisma.course.upsert({
      where: { id },
      update: { ...data, isActive: true },
      create: { id, ...data },
    });
  }
  console.log(`Cursos: ${COURSES.length}`);
};

const seedTests = async (): Promise<void> => {
  let questionCount = 0;

  for (const test of TESTS) {
    const { id, questions, ...testData } = test;

    await prisma.test.upsert({
      where: { id },
      update: { ...testData, isActive: true },
      create: { id, ...testData },
    });

    for (const question of questions) {
      const { id: questionId, ...questionData } = question;
      await prisma.question.upsert({
        where: { id: questionId },
        update: { ...questionData, testId: id },
        create: { id: questionId, ...questionData, testId: id },
      });
      questionCount++;
    }
  }

  console.log(`Tests: ${TESTS.length} (preguntas: ${questionCount})`);
};

const main = async (): Promise<void> => {
  assertNotProduction();
  prisma = new PrismaClient();

  console.log('Cargando datos de ejemplo...');
  await seedUser();
  await seedCompanies();
  await seedCourses();
  await seedTests();
  console.log('Seed terminado.');
};

main()
  .catch(error => {
    console.error('Error en el seed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma?.$disconnect();
  });
