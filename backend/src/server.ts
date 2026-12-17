import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import jwt from '@fastify/jwt';
import { authRoutes } from './routes/auth';
import { clientRoutes } from './routes/clients';
import { professionalRoutes } from './routes/professionals';
import { serviceRoutes } from './routes/services';
import { appointmentRoutes } from './routes/appointments';
import { transactionRoutes } from './routes/transactions';
import { publicRoutes } from './routes/public';
import authenticatePlugin from './plugins/authenticate';

const server = Fastify({
  logger: true,
});

// Registro de plugins
async function buildServer() {
  // CORS - Configurar origem do frontend
  let frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  
  // Remove espaços e barras no final
  frontendUrl = frontendUrl.trim().replace(/\/+$/, '');
  
  // Log para debug
  console.log('🔗 FRONTEND_URL configurada:', frontendUrl);
  
  // CORS restrito ao frontend configurado (+ localhost em desenvolvimento).
  // FRONTEND_URL aceita lista separada por vírgula.
  const allowedOrigins = frontendUrl.split(',').map((u) => u.trim()).filter(Boolean);
  if (process.env.NODE_ENV !== 'production') {
    allowedOrigins.push('http://localhost:3000', 'http://127.0.0.1:3000');
  }
  await server.register(cors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
    exposedHeaders: ['Content-Type', 'Authorization'],
  });

  // Security - Configurar Helmet para não bloquear CORS
  await server.register(helmet, {
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginEmbedderPolicy: false,
  });

  // JWT
  await server.register(jwt, {
    secret: (() => {
      const secret = process.env.JWT_SECRET;
      if (!secret || secret.length < 32) {
        if (process.env.NODE_ENV === 'production') {
          throw new Error('JWT_SECRET ausente ou curto demais (mínimo 32 caracteres)');
        }
        console.warn('⚠️ JWT_SECRET não configurado: usando segredo de desenvolvimento. NUNCA use assim em produção.');
        return 'dev-only-secret-nao-usar-em-producao-123456';
      }
      return secret;
    })(),
  });

  // Authenticate plugin
  await server.register(authenticatePlugin);

  // Health check
  server.get('/health', async () => {
    return { status: 'ok', service: 'BeautyFlow API' };
  });

  // Rotas
  await server.register(authRoutes);
  await server.register(clientRoutes);
  await server.register(professionalRoutes);
  await server.register(serviceRoutes);
  await server.register(appointmentRoutes);
  await server.register(transactionRoutes);
  await server.register(publicRoutes);

  return server;
}

export default buildServer;

