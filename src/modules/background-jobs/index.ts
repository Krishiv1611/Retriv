import mongoose from "mongoose";
import type { Agenda } from "agenda" with { "resolution-mode": "import" };
import type { Db } from "@agendajs/mongo-backend" with {
  "resolution-mode": "import",
};
import { runJobs } from "@/modules/background-jobs/runJobs";

let agendaInstance: Agenda | null = null;
let initPromise: Promise<Agenda> | null = null;

export function getAgenda(): Agenda {
  if (!agendaInstance) {
    throw new Error("Agenda is not initialized. Call initAgenda() first.");
  }
  return agendaInstance;
}

export async function initAgenda(
  registerJobs?: (agenda: Agenda) => void | Promise<void>
): Promise<Agenda> {
  if (agendaInstance) {
    return agendaInstance;
  }
  if (initPromise) {
    return initPromise;
  }

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error(
      "Mongoose connection is not ready. Connect to MongoDB before calling initAgenda()."
    );
  }

  initPromise = (async () => {
    const [{ Agenda: AgendaClass }, { MongoBackend }] = await Promise.all([
      import("agenda"),
      import("@agendajs/mongo-backend"),
    ]);

    const backend = new MongoBackend({
      mongo: db as unknown as Db,
      collection: process.env.AGENDA_COLLECTION || "jobs",
    });

    const instance = new AgendaClass({
      backend,
      processEvery: "5 seconds",
      maxConcurrency: 10,
      defaultConcurrency: 5,
    });

    instance.on("ready", () => {
      console.log("Agenda ready");
    });

    instance.on("error", (err: unknown) => {
      console.error("Agenda error:", err);
    });

    runJobs(instance);

    if (registerJobs) {
      await registerJobs(instance);
    }

    await instance.start();
    agendaInstance = instance;
    return instance;
  })().catch((err: unknown) => {
    initPromise = null;
    agendaInstance = null;
    throw err;
  });

  return initPromise;
}

export async function stopAgenda(): Promise<void> {
  initPromise = null;
  if (agendaInstance) {
    const active = agendaInstance;
    agendaInstance = null;
    await active.stop();
  }
}
