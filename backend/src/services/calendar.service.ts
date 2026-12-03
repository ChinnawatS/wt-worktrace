import { google } from 'googleapis';
import { getAuthorizedClient } from './auth.service';
import type { Task } from '../types';

const fmt = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };

// เพิ่ม task เป็น all-day event ใน Google Calendar (ปฏิทินหลักของ user)
export async function addTaskToCalendar(email: string, task: Task) {
  const auth = await getAuthorizedClient(email);
  const calendar = google.calendar({ version: 'v3', auth });

  const start = task.start_date ? new Date(task.start_date) : new Date();
  const endBase = task.end_date ? new Date(task.end_date) : start;
  const endExclusive = addDays(endBase, 1); // all-day end เป็น exclusive

  const res = await calendar.events.insert({
    calendarId: 'primary',
    requestBody: {
      summary: `[${task.project_name}] ${task.title}`,
      description: [task.description, task.note].filter(Boolean).join('\n\n') || undefined,
      start: { date: fmt(start) },
      end: { date: fmt(endExclusive) },
    },
  });
  return { id: res.data.id, htmlLink: res.data.htmlLink };
}
