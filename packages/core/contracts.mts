export interface FileEntry {
  path: string;
  sha256: string;
  size: number;
  lesson_id?: string;
}
export interface Manifest {
  schema_version: 1;
  name: "c2ai-agent-school";
  repository: string;
  version: string;
  revision: string;
  published_at: string;
  entry: "school.md";
  changelog: "CHANGELOG.md";
  minimum_loader_version: string;
  courses: { id: string; index: string; lessons: Pick<LearningNode, "id" | "path">[] }[];
  migrations: Record<string, string>;
  files: FileEntry[];
  content_id: string;
}
export interface LearningNode {
  id: string;
  title: string;
  path: string;
  prerequisites: string[];
}
export interface Lesson extends LearningNode {
  illustrated?: string;
  lab?: string;
  variant?: string;
  relatedText?: string;
  relatedLessons?: string[];
}
export interface Course {
  id: string;
  title: string;
  description: string;
  lessons: Lesson[];
  index: string;
  upstream?: string;
}
export interface Lab extends LearningNode {
  number: number;
}
export interface Route {
  id: string;
  title: string;
  description: string;
  sequence: string[];
}
export interface LearningGraph {
  courses: { id: string; lessons: LearningNode[] }[];
  labs: Lab[];
  routes: Route[];
}
export interface Catalog extends LearningGraph {
  courses: Course[];
}
export interface Curriculum {
  courses: (Omit<Course, "lessons" | "upstream"> & { lessonCount: number })[];
  labs: Lab[];
  routes: Route[];
}
