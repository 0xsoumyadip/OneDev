import { resolve } from "node:dns";
import { app } from "./src/app";
import { startQueue, stopQueue } from "queue";

const port = Number(process.env.PORT ?? 3001);

await startQueue();

const server = app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});

const shutdown = async() => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if(error) reject(error);
      else resolve()
    })
  })

  await stopQueue();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
