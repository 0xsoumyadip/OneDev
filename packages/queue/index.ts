import { PgBoss } from "pg-boss";
import { JOB_NAMES } from "validation";

let boss: PgBoss | null = null;
let startPromise: Promise<PgBoss> | null = null;

export function startQueue(): Promise<PgBoss> {
    if(startPromise) {
        return startPromise;
    }

    boss = new PgBoss(process.env.DATABASE_URL!);

    boss.on("error", (error) => {
        console.error("Queue error: ", error);
    });

    startPromise = boss.start()
    .then(() => boss!)
    .catch((error) => {
        boss = null;
        startPromise = null;
        throw error;
    });

    return startPromise;
}

export function getBoss(): PgBoss {
    if(!boss || !startPromise){
        throw new Error("Queue has not been initialized. Call startQueue() first.")
    }

    return boss;
}

export async function stopQueue(): Promise<void> {
    if(!boss || !startPromise){
        return;
    }

    const currentPromise = await startPromise;

    await currentPromise.stop();

    boss = null;
    startPromise = null;
}