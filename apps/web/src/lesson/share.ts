import background from '../assets/cartao-conquista.webp?inline';
import logo from '../assets/logo-escuro.svg?inline';
import { copy } from '../language/messages/lesson.ts';

export function stats(xp: number | undefined, accuracy: number | undefined, streak?: number) {
  const items: [string, string][] = [];
  if (streak) items.push([String(streak), streak === 1 ? copy().oneDay : copy().manyDays]);
  if (xp !== undefined) items.push([String(xp), 'XP']);
  if (accuracy !== undefined) items.push([accuracy + '%', copy().accuracy]);
  return items;
}

export async function sendCard(file: File) {
  const files = [file];
  if (navigator.share && navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, text: copy().learnFree + ' https://fluengo.org' });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

async function image(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  return img;
}

export async function shareAchievement(
  title: string,
  course: string,
  reward: Promise<number | undefined> | undefined,
  accuracy: number | undefined,
  streak: Promise<number | undefined>,
) {
  const [bg, brand, xp, days] = await Promise.all([image(background), image(logo), reward, streak]);
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error(copy().shareFailed);
  ctx.drawImage(bg, 0, 0, 1080, 1920);
  ctx.drawImage(brand, 350, 82, 380, 127);
  const gold = '#ffcf39';
  ctx.textAlign = 'center';
  function text(
    value: string,
    y: number,
    size: number,
    color = 'white',
    x = 540,
    weight = 700,
    max = 990,
  ) {
    if (!ctx) return;
    const font = (px: number) => weight + ' ' + px + 'px "Segoe UI",sans-serif';
    ctx.font = font(size);
    const width = ctx.measureText(value).width;
    if (width > max) ctx.font = font((size * max) / width);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y, max);
  }
  function box(x: number, y: number, w: number, h: number, r: number, color: string) {
    if (!ctx) return;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }
  text(copy().licaoConcluida, 321, 112, gold, 540, 900);
  text(title, 411, 70);
  text(course, 483, 49, '#93deff');
  const items = stats(xp, accuracy, days);
  if (items.length) {
    box(53, 1310, 974, 203, 46, '#102769');
    ctx.strokeStyle = '#3561b8';
    ctx.lineWidth = 3;
    ctx.stroke();
    const width = 972 / items.length;
    items.forEach(([value, label], i) => {
      const x = 54 + (i + 0.5) * width;
      if (i) box(54 + i * width, 1357, 3, 110, 1, '#4261a2');
      text(value, 1420, 91, gold, x, 900, width - 34);
      text(label, 1480, 40, 'white', x, 700, width - 32);
    });
  }
  text(copy().learnFree, 1613, 65);
  box(260, 1652, 560, 113, 56.5, '#1264ff');
  text('fluengo.org', 1730, 64, 'white', 540, 900);
  text(copy().getApp, 1839, 45, '#aedaff');
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error(copy().shareFailed);
  await sendCard(new File([blob], 'fluengo.png', { type: 'image/png' }));
}
