export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'QuizPulse API',
    version: '1.0.0',
    description: 'QuizPulse Modular Monolith REST API (Auth, Quizzes, Engine, Live, Gamification, Admin)',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  paths: {
    '/health': {
      get: {
        summary: 'Service readiness probe (PostgreSQL & Redis)',
        responses: {
          '200': { description: 'Healthy' },
          '503': { description: 'Degraded dependency' },
        },
      },
    },
    '/auth/register': {
      post: {
        summary: 'Register a STUDENT or INSTRUCTOR account',
        responses: {
          '201': { description: 'Account created' },
          '409': { description: 'Email or username conflict' },
        },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate and obtain access + rotated refresh token',
        responses: {
          '200': { description: 'Authenticated' },
          '401': { description: 'Invalid credentials' },
        },
      },
    },
    '/auth/refresh': {
      post: {
        summary: 'Rotate refresh token family',
        responses: {
          '200': { description: 'Tokens rotated' },
          '401': { description: 'Expired, missing, or reused token' },
        },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Revoke active refresh token family',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: {
        summary: 'Get authenticated principal profile',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Current user' } },
      },
    },
    '/users/me/profile': {
      get: {
        summary: 'Get current user profile',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Profile data' } },
      },
      patch: {
        summary: 'Update displayName, bio, avatarUrl, or preferences',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Updated profile' } },
      },
    },
    '/categories': {
      get: {
        summary: 'List active quiz categories',
        responses: { '200': { description: 'Categories list' } },
      },
    },
  },
};
