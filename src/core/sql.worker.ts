import initSqlJs, { type Database } from 'sql.js';
import wasm from 'sql.js/dist/sql-wasm.wasm?url';
import { createDatabase, gradeQuery, previewDatabase } from './database';
import type { Task } from './sqlTasks';

const engine = initSqlJs({locateFile: () => wasm});
let lab: Database | undefined;

self.onmessage = async (event: MessageEvent<{id: number; kind: 'run' | 'reset' | 'grade'; query?: string; task?: Task}>) => {
  const {id,kind,query,task} = event.data;
  try {
    const SQL = await engine;
    if (kind === 'reset' || !lab) {
      lab?.close();
      lab = createDatabase(SQL);
    }
    const result = kind === 'run' ? lab.exec(query ?? '') : undefined;
    const grade = kind === 'grade' && task ? gradeQuery(SQL, query ?? '', task) : undefined;
    self.postMessage({id,result,grade,tables: previewDatabase(lab)});
  } catch (error) {
    self.postMessage({id,error: error instanceof Error ? error.message : String(error)});
  }
};
