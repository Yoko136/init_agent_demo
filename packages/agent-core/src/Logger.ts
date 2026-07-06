// ============================================================
// agent-core/src/Logger.ts — 结构化日志
// ============================================================
// 比 console.log 多了：时间戳、日志级别、上下文标签、静默级别控制
// 不用 winston/pino 等第三方库，零依赖，够用就行
// ============================================================

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
  SILENT = 4,
}

export interface LogEntry {
  timestamp: string;
  level: string;
  tag: string;
  message: string;
  data?: Record<string, any>;
}

export class Logger {
  private level: LogLevel;

  constructor(
    private tag: string,
    level?: LogLevel,
  ) {
    this.level = level ?? LogLevel.INFO;
  }

  setLevel(level: LogLevel): void {
    this.level = level;
  }

  debug(message: string, data?: Record<string, any>): void {
    this.log(LogLevel.DEBUG, 'DEBUG', message, data);
  }

  info(message: string, data?: Record<string, any>): void {
    this.log(LogLevel.INFO, 'INFO', message, data);
  }

  warn(message: string, data?: Record<string, any>): void {
    this.log(LogLevel.WARN, 'WARN', message, data);
  }

  error(message: string, data?: Record<string, any>): void {
    this.log(LogLevel.ERROR, 'ERROR', message, data);
  }

  private log(level: LogLevel, label: string, message: string, data?: Record<string, any>): void {
    if (level < this.level) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level: label,
      tag: this.tag,
      message,
      ...(data ? { data } : {}),
    };

    const line = this.format(entry);

    switch (level) {
      case LogLevel.ERROR:
        console.error(line);
        break;
      case LogLevel.WARN:
        console.warn(line);
        break;
      default:
        console.log(line);
    }
  }

  private format(entry: LogEntry): string {
    const prefix = `${entry.timestamp} [${entry.level}] [${entry.tag}]`;
    if (entry.data) {
      return `${prefix} ${entry.message} ${JSON.stringify(entry.data)}`;
    }
    return `${prefix} ${entry.message}`;
  }
}

/** 全局日志级别，可通过环境变量 LOG_LEVEL 控制 */
export function getLogLevelFromEnv(): LogLevel {
  const raw = process.env.LOG_LEVEL?.toUpperCase();
  switch (raw) {
    case 'DEBUG': return LogLevel.DEBUG;
    case 'INFO': return LogLevel.INFO;
    case 'WARN': return LogLevel.WARN;
    case 'ERROR': return LogLevel.ERROR;
    case 'SILENT': return LogLevel.SILENT;
    default: return LogLevel.INFO;
  }
}
