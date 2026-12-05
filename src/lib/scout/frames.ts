import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import ffmpegStatic from "ffmpeg-static";

// Claude는 영상을 직접 못 받는다. Gemini가 막혔을 때만 ffmpeg로 프레임을 뽑아 이미지로 보낸다.
// ffmpeg는 FFMPEG_PATH → ffmpeg-static 패키지의 바이너리(배포 포함) → PATH 순으로 찾는다.

export const FRAME_FPS = 2;
const MAX_FRAMES = 60;

export interface Frame { t: number; jpegBase64: string }

function run(bin: string, args: string[]) {
  return new Promise<void>((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    p.stderr.on("data", (d) => (err = (err + d).slice(-500)));
    p.on("error", (e) => reject(new Error(`ffmpeg 실행 실패: ${e.message}`)));
    p.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg 종료 코드 ${code}: ${err}`))));
  });
}

export async function extractFrames(bytes: Buffer): Promise<Frame[]> {
  const dir = await mkdtemp(path.join(tmpdir(), "frames-"));
  try {
    const input = path.join(dir, "in.mp4");
    await writeFile(input, bytes);
    await run(process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-i", input,
      "-vf", `fps=${FRAME_FPS},scale=640:-2`, "-frames:v", String(MAX_FRAMES), "-q:v", "6",
      path.join(dir, "f_%03d.jpg"),
    ]);
    const files = (await readdir(dir)).filter((f) => f.startsWith("f_")).sort();
    return Promise.all(files.map(async (f, i) => ({ t: i / FRAME_FPS, jpegBase64: (await readFile(path.join(dir, f))).toString("base64") })));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
