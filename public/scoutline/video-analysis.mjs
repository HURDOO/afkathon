export const DEMO_VIDEO = Object.freeze({
  url: '/scoutline/media/pitching-demo.webm',
  title: 'Tim Peterson 투구 장면',
  credit: 'D. Benjamin Miller · Wikimedia Commons',
  license: 'CC0 1.0',
  sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tim_Peterson%27s_delivery.webm',
  duration: 7,
});

const MODEL_ROOT = '/scoutline/media/movenet';
const INPUT_SIZE = 192;
const MIN_KEYPOINT_SCORE = 0.28;
const SAMPLE_RATE = 9;
const MAX_SAMPLES = 160;
export const MAX_ANALYSIS_SECONDS = 45;

let modelPromise;
let demoPlaybackPromise;

function mediaEvent(target, event, signal, begin, timeout = 15_000) {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      clearTimeout(timer);
      target.removeEventListener(event, ready);
      target.removeEventListener('error', failed);
      signal?.removeEventListener('abort', aborted);
    };
    const ready = () => { cleanup(); resolve(); };
    const fail = (error) => { cleanup(); reject(error); };
    const failed = () => fail(new Error('영상 또는 분석 모델을 불러오지 못했습니다. 파일 형식을 확인해 주세요.'));
    const aborted = () => fail(signal.reason);
    const timer = setTimeout(() => fail(new Error('분석 파일을 읽는 데 시간이 너무 오래 걸립니다.')), timeout);
    target.addEventListener(event, ready, { once: true });
    target.addEventListener('error', failed, { once: true });
    signal?.addEventListener('abort', aborted, { once: true });
    begin();
  });
}

async function loadScript(filename) {
  const script = document.createElement('script');
  script.src = `${MODEL_ROOT}/${filename}`;
  try {
    await mediaEvent(script, 'load', null, () => document.head.append(script), 55_000);
  } finally {
    script.remove();
  }
}

function getModel() {
  if (!modelPromise) {
    modelPromise = (async () => {
      if (!globalThis.tf?.loadGraphModel) {
        // The bundled runtime assigns to this global before trying a dynamic Function.
        if (!('regeneratorRuntime' in globalThis)) {
          Object.defineProperty(globalThis, 'regeneratorRuntime', { configurable: true, writable: true });
        }
        await loadScript('tf.min.js');
      }
      const tf = globalThis.tf;
      try {
        if (!tf.wasm) await loadScript('tf-backend-wasm.min.js');
        tf.wasm.setWasmPaths(`${MODEL_ROOT}/`);
        if (!await tf.setBackend('wasm')) throw new Error('WebAssembly backend unavailable');
      } catch {
        await tf.setBackend('cpu');
      }
      const model = await tf.loadGraphModel(`${MODEL_ROOT}/model.json`);
      return { tf, model };
    })().catch((error) => {
      modelPromise = undefined;
      throw error;
    });
  }
  return modelPromise;
}

function demoPlayback() {
  if (!demoPlaybackPromise) {
    demoPlaybackPromise = fetch(DEMO_VIDEO.url, { signal: AbortSignal.timeout(75_000) })
      .then(async (response) => {
        if (!response.ok) throw new Error('시연 영상을 불러오지 못했습니다.');
        return URL.createObjectURL(await response.blob());
      }).catch((error) => {
        demoPlaybackPromise = undefined;
        throw error;
      });
  }
  return demoPlaybackPromise;
}

export async function prepareDemoAnalysis() {
  const [playbackUrl] = await Promise.all([demoPlayback(), getModel()]);
  return playbackUrl;
}

function frameArea(video, isDemo) {
  const { videoWidth: width, videoHeight: height } = video;
  if (isDemo) {
    const side = Math.min(width, height) * 0.56;
    return { x: width * 0.49 - side / 2, y: height * 0.42 - side / 2, width: side, height: side };
  }
  return { x: 0, y: 0, width, height };
}

function inferKeypoints(video, canvas, context, area, { tf, model }) {
  const scale = INPUT_SIZE / Math.max(area.width, area.height);
  const width = area.width * scale;
  const height = area.height * scale;
  context.clearRect(0, 0, INPUT_SIZE, INPUT_SIZE);
  context.drawImage(video, area.x, area.y, area.width, area.height,
    (INPUT_SIZE - width) / 2, (INPUT_SIZE - height) / 2, width, height);
  return tf.tidy(() => {
    const pixels = tf.browser.fromPixels(canvas).expandDims(0);
    const prediction = model.execute(pixels).dataSync();
    return Array.from({ length: 17 }, (_, index) => {
      const offset = index * 3;
      return { y: prediction[offset], x: prediction[offset + 1], score: prediction[offset + 2] };
    });
  });
}

function midpoint(left, right) {
  if (!left || !right) return null;
  return { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
}

function distance(left, right) {
  return Math.hypot(left.x - right.x, left.y - right.y);
}

function poseFrame(time, keypoints) {
  const reliable = keypoints.map((point) => point.score >= MIN_KEYPOINT_SCORE ? point : null);
  const shoulders = midpoint(reliable[5], reliable[6]);
  const hips = midpoint(reliable[11], reliable[12]);
  const feet = [reliable[15], reliable[16]];
  const wrists = [reliable[9], reliable[10]];
  const torso = hips && shoulders ? distance(hips, shoulders) : null;
  return {
    time, hips, wrists, torso,
    stride: feet.every(Boolean) ? distance(feet[0], feet[1]) : null,
    footHeight: hips && feet.every(Boolean) ? Math.min(feet[0].y, feet[1].y) - hips.y : null,
  };
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function round(value, digits = 2) {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function findPitchSpans(frames, torso, duration) {
  const peaks = [];
  for (const peak of frames) {
    if (!peak.hips || peak.stride === null || peak.stride < torso * 1.42) continue;
    const around = frames.filter(({ time }) => Math.abs(peak.time - time) <= 0.31);
    if (around.some(({ stride }) => stride > peak.stride)) continue;

    const preparation = frames.filter(({ time }) => time >= peak.time - 1.7 && time <= peak.time - 0.55);
    const preparedStride = median(preparation.map(({ stride }) => stride).filter(Number.isFinite));
    const preparedHip = preparation.find(({ hips }) => hips)?.hips;
    if (preparedStride === null || !preparedHip || (peak.stride - preparedStride) < torso * 0.48) continue;
    const shift = Math.abs(peak.hips.x - preparedHip.x) / torso;
    if (shift < 0.26) continue;

    const wrists = around.flatMap((frame) => frame.hips ? frame.wrists.filter(Boolean).map((wrist) => frame.hips.y - wrist.y) : []);
    if (!wrists.some((height) => height >= torso * 0.68)) continue;

    const standingFeet = preparation.slice(0, Math.max(3, Math.floor(preparation.length / 2)));
    const baselineHeight = median(standingFeet.map(({ footHeight }) => footHeight).filter(Number.isFinite));
    const initiation = baselineHeight === null ? null : preparation.find(({ footHeight }) =>
      footHeight !== null && baselineHeight - footHeight >= torso * 0.16);
    const followThrough = frames.find((frame) => frame.hips && frame.time >= peak.time + 0.36);
    peaks.push({
      time: peak.time,
      start: Math.max(0, (initiation?.time ?? peak.time - 1.05) - 0.2),
      end: Math.min(duration, (followThrough?.time ?? peak.time + 0.36) + 0.28),
      stride: peak.stride / torso,
      shift,
      legLift: Boolean(initiation),
      followShift: followThrough ? Math.abs(followThrough.hips.x - peak.hips.x) / torso : null,
    });
  }

  const spans = [];
  for (const peak of peaks.sort((left, right) => right.stride - left.stride)) {
    if (spans.some(({ time }) => Math.abs(time - peak.time) < 1.45)) continue;
    spans.push(peak);
  }
  return spans.sort((left, right) => left.time - right.time).slice(0, 16);
}

function repeatability(spans) {
  const measured = spans.filter(({ followShift }) => followShift !== null);
  if (measured.length < 2) return null;
  const descriptors = measured.map(({ start, time, stride, shift, followShift }) => [time - start, stride, shift, followShift]);
  const centers = descriptors[0].map((_, index) => median(descriptors.map((descriptor) => descriptor[index])));
  const variation = descriptors.flatMap((descriptor) => descriptor.map((value, index) =>
    Math.abs(value - centers[index]) / Math.max(0.35, centers[index])));
  const mean = variation.reduce((sum, value) => sum + value, 0) / variation.length;
  return Math.round(100 * Math.max(0, 1 - mean));
}

function summarize(frames, duration) {
  const reliableFrames = frames.filter(({ torso, stride }) => torso >= 0.028 && stride !== null);
  const tracking = reliableFrames.length / frames.length;
  const torso = median(reliableFrames.map((frame) => frame.torso));
  const spans = torso && tracking >= 0.28 ? findPitchSpans(frames, torso, duration) : [];
  const mechanicsScore = repeatability(spans);
  const clips = spans.map((span, index) => {
    const prep = span.legLift ? '디딤발이 올라가는 준비 동작이 관찰됐습니다.' : '준비 구간의 발 들기 유형은 미측정입니다.';
    const shift = `골반 중심의 화면상 좌우 이동은 몸통 길이의 약 ${round(span.shift, 1)}배입니다.`;
    const finish = span.followShift === null
      ? '팔로스루 구간의 이동은 미측정입니다.'
      : `최대 보폭 이후 골반 중심은 화면에서 몸통 길이의 약 ${round(span.followShift, 1)}배 이동했습니다.`;
    return {
      label: `투구 후보 ${index + 1}`, start: round(span.start), end: round(span.end),
      observation: `${prep} ${shift} ${finish}`,
    };
  });

  const observations = [
    `샘플 ${frames.length}프레임 중 ${reliableFrames.length}프레임에서 어깨·골반·발목 좌표를 확보했습니다.`,
    ...clips.map((clip) => clip.observation),
  ];
  const limitations = [
    '시점이 고정된 한 명의 투수를 기준으로 화면상의 동작 후보를 찾습니다. 카메라 이동과 가림은 결과에 영향을 줄 수 있습니다.',
    '골반 중심과 보폭은 2D 화면에서 관찰한 값입니다. 구속, 회전수, 정확한 릴리스 시점과 관절 각도는 미측정입니다.',
  ];
  if (mechanicsScore === null) limitations.push('동일한 각도의 투구가 2회 이상 관찰되어야 동작 일관성을 계산할 수 있습니다.');
  if (!clips.length) limitations.push('투구 후보의 근거가 부족합니다. 전신이 보이는 고정 시점의 단일 투수 영상을 등록해 주세요.');

  return {
    method: 'MoveNet Lightning · 2D 자세 추정',
    summary: clips.length ? `투구 동작 후보 ${clips.length}개를 찾았습니다.` : '영상에서 신뢰할 수 있는 투구 동작 후보를 찾지 못했습니다.',
    duration: round(duration), mechanicsScore, tracking: Math.round(tracking * 100),
    pitchCount: clips.length, clips, observations, limitations,
  };
}

export async function analyzeVideo(sourceUrl, { onProgress = () => {}, signal } = {}) {
  const isDemo = new URL(sourceUrl, location.href).pathname === DEMO_VIDEO.url;
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    onProgress(2);
    const playbackUrl = isDemo ? await prepareDemoAnalysis() : sourceUrl;
    await mediaEvent(video, 'loadeddata', signal, () => { video.src = playbackUrl; });
    if (!Number.isFinite(video.duration) || video.duration < 1) throw new Error('1초 이상의 영상을 선택해 주세요.');
    if (video.duration > MAX_ANALYSIS_SECONDS) throw new Error(`영상은 ${MAX_ANALYSIS_SECONDS}초 이하로 잘라 등록해 주세요.`);

    const runtime = await getModel();
    signal?.throwIfAborted();
    onProgress(15);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = INPUT_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('이 브라우저에서 영상 프레임을 읽을 수 없습니다.');
    const area = frameArea(video, isDemo);
    const frames = [];
    const sampleCount = Math.min(MAX_SAMPLES, Math.ceil(video.duration * SAMPLE_RATE));

    for (let index = 0; index < sampleCount; index++) {
      signal?.throwIfAborted();
      const time = (video.duration / sampleCount) * (index + 0.5);
      await mediaEvent(video, 'seeked', signal, () => { video.currentTime = time; });
      const keypoints = inferKeypoints(video, canvas, context, area, runtime);
      frames.push(poseFrame(time, keypoints));
      onProgress(Math.round(15 + ((index + 1) / sampleCount) * 80));
    }

    const result = summarize(frames, video.duration);
    onProgress(100);
    return result;
  } finally {
    video.removeAttribute('src');
    video.load();
  }
}
