type LogFields = Record<string, unknown>;

function serializeError(error: unknown) {
  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack,
    };
  }

  return error;
}

function write(level: "info" | "warn" | "error", message: string, fields: LogFields = {}) {
  const payload: LogFields = {
    time: new Date().toISOString(),
    level,
    message,
    ...fields,
  };

  if (payload.error !== undefined) {
    payload.error = serializeError(payload.error);
  }

  const line = JSON.stringify(payload);

  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info(message: string, fields?: LogFields) {
    write("info", message, fields);
  },
  warn(message: string, fields?: LogFields) {
    write("warn", message, fields);
  },
  error(message: string, fields?: LogFields) {
    write("error", message, fields);
  },
};
