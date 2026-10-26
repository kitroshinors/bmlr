import { ContentError } from '../errors.mjs';

/**
 * Ordered, deterministic theme taxonomy. The first rule whose keyword appears
 * in `column` wins; `general` is the explicit fallback.
 */
