type LogLevel = 'info' | 'warn' | 'error';

function write(level: LogLevel, message: string, detail?: unknown): void {
  const output = { timestamp: new Date().toISOString(), level, message } as Record<string, unknown>;
  if (detail instanceof Error) output.error = { name: detail.name, message: detail.message };
  else if (detail !== undefined) output.detail = detail;
  const line = JSON.stringify(output);
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export const logger = {
  info: (message: string, detail?: unknown) => write('info', message, detail),
  warn: (message: string, detail?: unknown) => write('warn', message, detail),
  error: (message: string, detail?: unknown) => write('error', message, detail),
};
