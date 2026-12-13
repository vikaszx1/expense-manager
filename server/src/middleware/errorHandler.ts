import type { ErrorRequestHandler, RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

/** Zod issues -> { "field.path": ["message", ...] } for easy mapping onto form fields. */
export function fieldErrors(err: ZodError): Record<string, string[]> {
  const out: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = issue.path.join('.') || '_';
    (out[key] ??= []).push(issue.message);
  }
  return out;
}

const UNIQUE_MESSAGES: Record<string, string> = {
  gstin: 'A vendor with this GSTIN already exists',
  invoiceNumber: 'This vendor already has an invoice with this number',
};

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.path} not found` } });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: { code: 'VALIDATION_ERROR', message: 'Please fix the highlighted fields', details: fieldErrors(err) },
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const fields = ([] as string[]).concat((err.meta?.target as string[] | string | undefined) ?? []);
      const field = fields.find((f) => UNIQUE_MESSAGES[f]);
      res.status(409).json({
        error: {
          code: 'DUPLICATE',
          message: field ? UNIQUE_MESSAGES[field] : 'A record with these details already exists',
          details: field ? { [field]: [UNIQUE_MESSAGES[field]] } : undefined,
        },
      });
      return;
    }
    if (err.code === 'P2003') {
      res.status(409).json({ error: { code: 'IN_USE', message: 'This record is referenced by other records' } });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Record not found' } });
      return;
    }
  }

  if (err?.type === 'entity.parse.failed') {
    res.status(400).json({ error: { code: 'BAD_JSON', message: 'Request body is not valid JSON' } });
    return;
  }

  console.error(err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.' } });
};
