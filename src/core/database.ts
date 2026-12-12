import type { Database, QueryExecResult, SqlJsStatic, SqlValue } from 'sql.js';
import type { Task } from './sqlTasks';

export const tables = ['Students', 'Groups', 'Teachers', 'Courses', 'Grades', 'Enrollments'];
const schema = `
PRAGMA foreign_keys=ON;
CREATE TABLE Groups(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE,program TEXT NOT NULL);
CREATE TABLE Students(id INTEGER PRIMARY KEY,full_name TEXT NOT NULL,year INTEGER NOT NULL CHECK(year BETWEEN 1 AND 6),group_id INTEGER REFERENCES Groups(id));
CREATE TABLE Teachers(id INTEGER PRIMARY KEY,full_name TEXT NOT NULL,department TEXT NOT NULL);
CREATE TABLE Courses(id INTEGER PRIMARY KEY,title TEXT NOT NULL UNIQUE,credits INTEGER NOT NULL CHECK(credits > 0),teacher_id INTEGER REFERENCES Teachers(id));
CREATE TABLE Grades(id INTEGER PRIMARY KEY,student_id INTEGER NOT NULL REFERENCES Students(id),course_id INTEGER NOT NULL REFERENCES Courses(id),score INTEGER NOT NULL CHECK(score BETWEEN 2 AND 5));
CREATE TABLE Enrollments(student_id INTEGER REFERENCES Students(id),course_id INTEGER REFERENCES Courses(id),semester TEXT NOT NULL,PRIMARY KEY(student_id,course_id,semester));
INSERT INTO Groups VALUES (1,'ИВТ-101','Вычислительная техника'),(2,'ПИ-102','Программная инженерия'),(3,'ИБ-201','Информационная безопасность'),(4,'ИВТ-102','Вычислительная техника');
INSERT INTO Students VALUES (1,'Анна Миронова',1,1),(2,'Илья Соколов',1,1),(3,'Лейла Ахметова',1,2),(4,'Михаил Ким',1,2),(5,'Вера Орлова',2,3),(6,'Денис Лебедев',2,3),(7,'Ева Волкова',1,2),(8,'Артём Гусев',1,NULL);
INSERT INTO Teachers VALUES (1,'Нина Павлова','Информатика'),(2,'Олег Романов','Математика'),(3,'Светлана Зорина','Прикладные системы'),(4,'Павел Юдин','Физика'),(5,'Алёна Левина','Математика');
INSERT INTO Courses VALUES (1,'Теория информации',5,1),(2,'Дискретная математика',5,2),(3,'Базы данных',4,3),(4,'Программирование',6,1),(5,'Физика',4,4),(6,'Проектный семинар',2,NULL);
INSERT INTO Grades VALUES (1,1,1,5),(2,2,1,4),(3,3,1,5),(4,4,2,3),(5,5,2,5),(6,2,2,4),(7,6,3,4),(8,1,3,5),(9,4,4,3),(10,3,3,4);
INSERT INTO Enrollments VALUES (1,1,'2026-осень'),(2,1,'2026-осень'),(3,3,'2026-осень'),(4,4,'2026-осень'),(5,2,'2026-осень'),(6,3,'2026-осень');
`;

export function createDatabase(SQL: SqlJsStatic, alternate = false) {
  const db = new SQL.Database();
  db.run(schema);
  if (alternate) db.run(`
    INSERT INTO Students VALUES(12,'Софья Лукина',1,1),(13,'Данил Новиков',3,4);
    INSERT INTO Courses VALUES(12,'Численные методы',7,2);
    INSERT INTO Grades VALUES(15,12,1,2),(16,12,12,5),(17,13,12,5);
    UPDATE Grades SET score=2 WHERE id=2;
    UPDATE Courses SET credits=3 WHERE id=5;
  `);
  return db;
}

export const identifier = (value: string) => '"' + value.replaceAll('"', '""') + '"';
const normal = (value: SqlValue) => value instanceof Uint8Array ? { blob: Array.from(value) } :
  typeof value === 'number' ? Number(value.toPrecision(13)) : value;
const rowKeys = (rows: SqlValue[][]) => rows.map(row => JSON.stringify(row.map(normal)));
export function equalResults(actual: QueryExecResult[], expected: QueryExecResult[], ordered = false) {
  return actual.length === expected.length && actual.every((result, index) => {
    const target = expected[index];
    if (result.columns.length !== target.columns.length) return false;
    const a = rowKeys(result.values);
    const b = rowKeys(target.values);
    if (!ordered) { a.sort(); b.sort(); }
    return JSON.stringify(a) === JSON.stringify(b);
  });
}

function snapshot(db: Database) {
  const objects = db.exec("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE name NOT LIKE 'sqlite_%' ORDER BY type,name")[0]?.values ?? [];
  return JSON.stringify(objects.map(([type, name, table, definition]) => {
    const quoted = identifier(String(name));
    if (type !== 'table') return [type, name, table, definition];
    const columns = db.exec('PRAGMA table_xinfo(' + quoted + ')')[0]?.values;
    const links = db.exec('PRAGMA foreign_key_list(' + quoted + ')')[0]?.values;
    const indexes = db.exec('PRAGMA index_list(' + quoted + ')')[0]?.values ?? [];
    const indexDetails = indexes.map(([, index,, origin, partial]) => [
      origin, partial, db.exec('PRAGMA index_xinfo(' + identifier(String(index)) + ')')[0]?.values
    ]).map(item => JSON.stringify(item)).sort();
    const constraints = String(definition).match(/\b(?:CHECK\s*\(|COLLATE\s+\w+|GENERATED\s+ALWAYS|WITHOUT\s+ROWID|STRICT\s*$|AUTOINCREMENT)/gi);
    return [type, name, columns, links, indexDetails, constraints?.map(s => s.toUpperCase().replace(/\s+/g, ' ')),
      rowKeys(db.exec('SELECT * FROM ' + quoted)[0]?.values ?? []).sort()];
  }));
}

export function previewDatabase(db: Database) {
  const names = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")[0]?.values.flat() ?? [];
  return names.map(value => {
    const name = String(value);
    const quoted = identifier(name);
    return {name, columns: db.exec('PRAGMA table_info(' + quoted + ')')[0]?.values ?? [],
      data: db.exec('SELECT * FROM ' + quoted + ' LIMIT 50')[0]};
  });
}

function executeRead(db: Database, query: string) {
  db.run('PRAGMA query_only=ON');
  // The SQL is user-authored. Query-only mode plus a final state check also covers PRAGMA changes.
  return db.exec(query);
}

export function gradeQuery(SQL: SqlJsStatic, query: string, task: Task) {
  if (!query.trim()) return {pass: false, message: 'Введите запрос перед проверкой.'};
  for (const alternate of [false, true]) {
    const learner = createDatabase(SQL, alternate);
    const reference = createDatabase(SQL, alternate);
    try {
      const expected = reference.exec(task.answer);
      const actual = task.change ? learner.exec(query) : executeRead(learner, query);
      if (!equalResults(actual, expected, task.ordered)) {
        return {pass: false, message: alternate ? 'Запрос не учитывает один из случаев в дополнительном наборе данных.' :
          task.ordered ? 'Сверьте значения, столбцы и порядок строк.' : 'Сверьте значения, число строк и последовательность столбцов.'};
      }
      if (snapshot(learner) !== snapshot(reference)) return {pass: false, message: 'Структура или данные после запроса отличаются от ожидаемых.'};
      // BEGIN succeeds only with no open transaction. Otherwise the resulting edits are still pending.
      learner.run('BEGIN; ROLLBACK;');
    } catch (error) {
      return {pass: false, message: error instanceof Error ? error.message : String(error)};
    } finally { learner.close(); reference.close(); }
  }
  return {pass: true, message: 'Решение прошло проверку на двух наборах данных.'};
}
