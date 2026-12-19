import { shapeFile, speak } from './filmTools.js';
import { copyFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fps, captionLines, lengthOf, type Timeline } from '../shared/edit.js';
import { layerLines, type Camera } from '../shared/finishing.js';

// Expressions are built only from validated numeric fields. Keep user text in separate files.
function curve(t: Timeline, field: keyof Camera, clock: string) {
  const keys = t.keys;
  if (!keys.length) return String(t.camera[field]);
  let expr = String(keys.at(-1)![field]);
  for (let i = keys.length - 2; i >= 0; i--) {
    const a = keys[i],
      b = keys[i + 1];
    const u = 'clip((' + clock + '-' + a.frame + ')/' + (b.frame - a.frame) + ',0,1)';
    const v = t.ease ? '((1-cos(PI*' + u + '))/2)' : u;
    expr =
      'if(lt(' +
      clock +
      ',' +
      b.frame +
      '),' +
      a[field] +
      '+(' +
      (b[field] - a[field]) +
      ')*' +
      v +
      ',' +
      expr +
      ')';
  }
  return expr;
}
export async function finishVideo(
  dir: string,
  t: Timeline,
  width: number,
  height: number,
  filters: string[],
  audio: boolean,
) {
  const stack: string[] = [];
  if (t.mirrorX) stack.push('hflip');
  if (t.mirrorY) stack.push('vflip');
  const g = t.grade;
  if (g.brightness !== 100 || g.contrast !== 100) {
    const value =
      'clip((val*' + g.brightness / 100 + '-127.5)*' + g.contrast / 100 + '+127.5,0,255)';
    stack.push("lutrgb=r='" + value + "':g='" + value + "':b='" + value + "'");
  }
  if (g.saturation !== 100) stack.push('hue=s=' + g.saturation / 100);
  if (g.blur) stack.push('gblur=sigma=' + (g.blur * width) / 1000);
  const cams = t.keys.length ? t.keys : [t.camera];
  if (cams.some((k) => k.zoom !== 100)) {
    stack.push(
      "zoompan=z='(" +
        curve(t, 'zoom', 'on') +
        ")/100':x='(iw-iw/zoom)*(" +
        curve(t, 'x', 'on') +
        ")/100':y='(ih-ih/zoom)*(" +
        curve(t, 'y', 'on') +
        ")/100':d=1:s=" +
        width +
        'x' +
        height +
        ':fps=' +
        fps,
    );
  }
  if (cams.some((k) => k.angle !== 0))
    stack.push("rotate='(" + curve(t, 'angle', 'n') + ")*PI/180':fillcolor=black");
  if (t.captions.length || t.layers.some((l) => l.kind === 'Title')) {
    if (process.platform === 'win32')
      await copyFile(
        join(process.env.SystemRoot || 'C:/Windows', 'Fonts', 'arial.ttf'),
        join(dir, 'caption.ttf'),
      );
  }
  const visible = (start: number, end: number) =>
    ":enable='between(n," + start + ',' + (end - 1) + ")'";
  let count = 0;
  async function title(
    text: string,
    x: number,
    y: number,
    size: number,
    color: string,
    plate: boolean,
    alpha: string,
    start: number,
    end: number,
    caption = false,
  ) {
    const file = 'text' + count++ + '.txt';
    await writeFile(join(dir, file), text);
    stack.push(
      'drawtext=' +
        (process.platform === 'win32' ? 'fontfile=caption.ttf:' : '') +
        'textfile=' +
        file +
        ':expansion=none:fontsize=w*' +
        size / 100 +
        ':fontcolor=0x' +
        color.slice(1) +
        ":alpha='" +
        alpha +
        "'" +
        (plate ? ':box=1:boxcolor=black@0.7:boxborderw=5' : '') +
        ":x='w*" +
        x / 100 +
        "-tw/2':y='" +
        (caption ? '(h-th)*' + y / 100 : 'h*' + y / 100 + '-th/2') +
        "'" +
        visible(start, end),
    );
  }
  let base = 'timeline';
  // Grade the main cut first, then composite the independent muted video layers.
  for (const [i, layer] of (t.videoLayers ?? []).entries()) {
    const ready = 'layerbase' + i;
    const overlay = 'layerfootage' + i;
    const output = 'layeroutput' + i;
    const w = Math.max(2, Math.floor((width * 0.34) / 2) * 2);
    const h = Math.max(2, Math.floor((height * 0.34) / 2) * 2);
    const x = layer.corner % 2 ? 'W*.04' : 'W-w-W*.04';
    const y = layer.corner >= 2 ? 'H*.04' : 'H-h-H*.04';
    filters.push(
      '[' + base + ']' + (stack.length ? stack.splice(0).join(',') : 'null') + '[' + ready + ']',
    );
    filters.push(
      '[' +
        layer.source +
        ':v:0]trim=start=' +
        layer.start / fps +
        ':end=' +
        layer.end / fps +
        ',setpts=PTS-STARTPTS,fps=30,scale=' +
        w +
        ':' +
        h +
        ':force_original_aspect_ratio=decrease:force_divisible_by=2,pad=' +
        w +
        ':' +
        h +
        ':(ow-iw)/2:(oh-ih)/2,setsar=1,setpts=PTS+' +
        layer.at / fps +
        '/TB[' +
        overlay +
        ']',
    );
    filters.push(
      '[' +
        ready +
        '][' +
        overlay +
        ']overlay=x=' +
        x +
        ':y=' +
        y +
        ":eof_action=pass:repeatlast=0:enable='gte(t," +
        layer.at / fps +
        ')*lt(t,' +
        (layer.at + layer.end - layer.start) / fps +
        ")'[" +
        output +
        ']',
    );
    base = output;
  }
  for (const [i, l] of t.layers.entries()) {
    if (l.kind === 'Box' && l.shape && l.shape !== 'Rectangle' && l.shape !== 'Line') {
      const file = 'shape' + i + '.pam';
      await shapeFile(dir, file, l, width, height);
      const next = 'composite' + i;
      filters.push('movie=' + file + ':dec_threads=1,format=rgba[mask' + i + ']');
      filters.push(
        '[' + base + ']' + (stack.length ? stack.splice(0).join(',') : 'null') + '[base' + i + ']',
      );
      filters.push(
        '[base' +
          i +
          '][mask' +
          i +
          ']overlay=x=W*' +
          l.x / 100 +
          '-w/2:y=H*' +
          l.y / 100 +
          '-h/2' +
          visible(l.start, l.end) +
          '[' +
          next +
          ']',
      );
      base = next;
    } else if (l.kind === 'Box') {
      stack.push(
        'drawbox=x=iw*' +
          (l.x - l.width / 2) / 100 +
          ':y=ih*' +
          (l.y - l.height / 2) / 100 +
          ':w=iw*' +
          l.width / 100 +
          ':h=ih*' +
          l.height / 100 +
          ':color=0x' +
          l.color.slice(1) +
          '@' +
          l.opacity / 100 +
          ':t=fill' +
          visible(l.start, l.end),
      );
    } else {
      const phase = 'clip((n-' + l.start + ')/' + Math.min(12, l.end - l.start) + ',0,1)';
      await title(
        layerLines(l),
        l.x,
        l.y,
        l.size,
        l.color,
        l.plate,
        String(l.opacity / 100) + (l.enter === 'Still' ? '' : '*' + phase),
        l.start,
        l.end,
      );
      if (l.enter === 'Rise')
        stack[stack.length - 1] = stack
          .at(-1)!
          .replace("-th/2'", '-th/2+h*0.06*(1-' + phase + ")'");
    }
  }
  for (const c of t.captions)
    await title(
      captionLines(c.text),
      50,
      t.captionY,
      t.captionSize,
      t.captionColor,
      t.captionPlate,
      '1',
      c.start,
      c.end,
      true,
    );
  if (stack.length) filters.push('[' + base + ']' + stack.join(',') + '[graded]');
  const sound: string[] = [];
  const n = lengthOf(t);
  if (audio && t.fadeIn) sound.push('afade=t=in:st=0:d=' + Math.min(t.fadeIn, n) / fps);
  if (audio && t.fadeOut)
    sound.push(
      'afade=t=out:st=' + Math.max(0, n - t.fadeOut) / fps + ':d=' + Math.min(t.fadeOut, n) / fps,
    );
  if (sound.length) filters.push('[sound]' + sound.join(',') + '[mix]');
  let output = sound.length ? '[mix]' : '[sound]';
  if (t.voice) {
    await speak(dir, t.voice);
    filters.push(
      'amovie=voice.wav,volume=' +
        t.voice.gain +
        ',adelay=' +
        Math.round((t.voice.start / fps) * 1000) +
        ':all=1[narration]',
    );
    filters.push(output + '[narration]amix=inputs=2:duration=first:normalize=0[voiced]');
    output = '[voiced]';
  }
  return { label: stack.length ? 'graded' : base, sound: output };
}
