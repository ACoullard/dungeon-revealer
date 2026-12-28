import { DatabaseSync } from "node:sqlite";
import * as path from "path";
import * as migration0 from "./migrations/0";
import * as migration1 from "./migrations/1";
import * as migration2 from "./migrations/2";
import * as migration3 from "./migrations/3";
import * as migration4 from "./migrations/4";
import * as migration5 from "./migrations/5";
import * as migration6 from "./migrations/6";
import * as migration7 from "./migrations/7";
import * as migration8 from "./migrations/8";
import * as migration9 from "./migrations/9";

const runMigrations = (
  db: DatabaseSync,
  { dataPath }: { dataPath: string },
) => {
  const result = db.prepare(`PRAGMA "user_version";`).get();
  const userVersion = Number(result?.user_version ?? 0);

  switch (userVersion) {
    case 0: {
      migration0.migrate({ db });
    }
    // falls through
    case 1: {
      migration1.migrate({ db, dataPath });
    }
    // falls through
    case 2: {
      migration2.migrate({ db });
    }
    // falls through
    case 3: {
      migration3.migrate({ db });
    }
    // falls through
    case 4: {
      migration4.migrate({ db });
    }
    // falls through
    case 5: {
      migration5.migrate({ db });
    }
    // falls through
    case 6: {
      migration6.migrate({ db });
    }
    // falls through
    case 7: {
      migration7.migrate({ db });
    }
    // falls through
    case 8: {
      migration8.migrate({ db });
    }
    // falls through
    case 9: {
      migration9.migrate({ db });
    }
  }
};

export const initialize = ({
  dataPath,
  databasePath = path.join(dataPath, `db.sqlite`),
}: {
  dataPath: string;
  databasePath?: string;
}) => {
  const db = new DatabaseSync(databasePath);
  runMigrations(db, { dataPath });
  return db;
};
