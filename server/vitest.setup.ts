// Dummy env for unit tests only — no real DB/OpenAI is contacted by the
// unit tests (Prisma/OpenAI calls are mocked or never reached).
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test?schema=public";
process.env.JWT_SECRET = "test-secret-for-unit-tests-only";
process.env.OPENAI_API_KEY = "";
