import { getLesson } from '../../content/registry';
import { LessonPlayer } from '../lesson/LessonPlayer';
import { href } from '../../app/router';

export function LessonScreen({ id, step }: { id: string; step: number }) {
  const lesson = getLesson(id);
  if (!lesson) return <div className="page-narrow"><p>השיעור לא נמצא. <a href={href('home')}>חזרה לבית</a></p></div>;
  return <LessonPlayer key={`${id}/${step}`} lesson={lesson} startStep={step} />;
}
