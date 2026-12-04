import { AppError } from '../utils/AppError.js';
import { formatZodIssues } from '../utils/formatZodIssues.js';

const SOURCES = ['params', 'query', 'body'];

export function validate(schemas) {
  return (req, _res, next) => {
    const parsed = {};
    const details = [];

    for (const source of SOURCES) {
      if (!schemas[source]) {
        continue;
      }

      const result = schemas[source].safeParse(req[source] ?? {});

      if (result.success) {
        parsed[source] = result.data;
      } else {
        details.push(...formatZodIssues(result.error, source));
      }
    }

    if (details.length > 0) {
      throw AppError.validation(details);
    }

    for (const [source, value] of Object.entries(parsed)) {
      Object.defineProperty(req, source, {
        value,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    }

    next();
  };
}
