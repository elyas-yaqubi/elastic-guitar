import { describe, expect, it } from 'vitest';
import { readConfig } from './config';

describe('readConfig', () => {
  it('falls back to local defaults when env is empty', () => {
    const cfg = readConfig({}, '');
    expect(cfg.apiUrl).toBe('http://localhost:3000');
    expect(cfg.debug).toBe(false);
  });

  it('reads VITE_* vars and the debug query flag', () => {
    const cfg = readConfig({ VITE_API_URL: 'https://api.example.com' }, '?debug=1');
    expect(cfg.apiUrl).toBe('https://api.example.com');
    expect(cfg.debug).toBe(true);
  });
});
