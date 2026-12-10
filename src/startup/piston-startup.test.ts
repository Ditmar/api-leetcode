import { describe, expect, it, vi } from 'vitest';
import { validatePistonAtStartup } from './piston-startup';

describe('validatePistonAtStartup', () => {
  it('starts in optional mode without calling Piston and logs a warning', async () => {
    const validateRuntimes = vi.fn();
    const logger = { warn: vi.fn(), error: vi.fn() };

    await expect(
      validatePistonAtStartup({
        codeRunner: { validateRuntimes },
        required: false,
        logger,
      })
    ).resolves.toBe(true);

    expect(validateRuntimes).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledWith(
      expect.stringContaining('PISTON_REQUIRED=false')
    );
  });

  it('validates runtimes before startup in required mode', async () => {
    const validateRuntimes = vi.fn().mockResolvedValue(undefined);
    const logger = { warn: vi.fn(), error: vi.fn() };

    await expect(
      validatePistonAtStartup({
        codeRunner: { validateRuntimes },
        required: true,
        logger,
      })
    ).resolves.toBe(true);

    expect(validateRuntimes).toHaveBeenCalledOnce();
    expect(logger.error).not.toHaveBeenCalled();
  });

  it('stops startup with a non-zero exit when required validation fails', async () => {
    const validateRuntimes = vi
      .fn()
      .mockRejectedValue(new Error('Piston is unavailable'));
    const exit = vi.fn();
    const logger = { warn: vi.fn(), error: vi.fn() };

    await expect(
      validatePistonAtStartup({
        codeRunner: { validateRuntimes },
        required: true,
        logger,
        exit,
      })
    ).resolves.toBe(false);

    expect(exit).toHaveBeenCalledWith(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.stringContaining('Piston is unavailable')
    );
  });
});
