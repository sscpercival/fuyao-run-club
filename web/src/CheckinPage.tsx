import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import SiteLayout from "./SiteLayout";
import { formatActivityDate, readRememberedIdentity, rememberIdentity, useActivities } from "./activities";
import {
  ACCEPTED_IMAGE_TYPES,
  formatDuration,
  formatPace,
  parseDuration,
  parseOptionalNumber,
  parsePositiveNumber,
  submitCheckin,
  submitRun,
  todayInShanghai,
  uploadImage,
  validateImageFile,
} from "./checkin";

type Tab = "checkin" | "run";
type Identity = { name: string; studentId: string };
interface ActivityOption {
  id: number;
  label: string;
}

const inputClass = "mt-2 min-h-11 w-full border border-gold/45 bg-paper px-3 text-sm outline-none focus:border-cinnabar";
const fileInputClass =
  "mt-2 block min-h-11 w-full max-w-full min-w-0 cursor-pointer overflow-hidden border border-gold/45 bg-paper text-sm file:mr-3 file:min-h-10 file:border-0 file:border-r file:border-gold/45 file:bg-mountain/10 file:px-4 file:text-sm file:text-ink";

function useFilePreview() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState("");

  useEffect(() => {
    if (!file) {
      setPreviewUrl("");
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return { file, setFile, previewUrl };
}

function ActivitySelect({
  id,
  value,
  onChange,
  activities,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  activities: ActivityOption[];
}) {
  return (
    <div>
      <label htmlFor={id} className="text-sm">关联活动（选填）</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">不关联活动</option>
        {activities.map((activity) => (
          <option key={activity.id} value={String(activity.id)}>{activity.label}</option>
        ))}
      </select>
    </div>
  );
}

function PhotoField({
  id,
  label,
  hint,
  fileName,
  previewUrl,
  inputKey,
  onSelect,
}: {
  id: string;
  label: string;
  hint: string;
  fileName: string;
  previewUrl: string;
  inputKey: number;
  onSelect: (file: File | null) => void;
}) {
  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    onSelect(event.target.files?.[0] ?? null);
  }

  return (
    <div className="min-w-0">
      <label htmlFor={id} className="text-sm">{label}</label>
      <input
        key={inputKey}
        id={id}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        onChange={handleChange}
        className={fileInputClass}
      />
      <p className="mt-2 text-xs leading-5 text-muted">{hint}</p>
      {fileName && previewUrl && (
        <figure className="mt-3">
          <img
            src={previewUrl}
            alt={`${label}预览`}
            className="h-40 w-full max-w-[240px] border border-gold/40 object-cover"
          />
          <figcaption className="mt-1 break-all text-xs text-muted">已选择：{fileName}</figcaption>
        </figure>
      )}
    </div>
  );
}

function CheckinForm({
  identity,
  onIdentityChange,
  activities,
}: {
  identity: Identity;
  onIdentityChange: (identity: Identity) => void;
  activities: ActivityOption[];
}) {
  const { file, setFile, previewUrl } = useFilePreview();
  const [activityId, setActivityId] = useState("");
  const [note, setNote] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const nextIdentity = { name: identity.name.trim(), studentId: identity.studentId.trim() };
    if (nextIdentity.name.length === 0) {
      setError("请填写姓名");
      return;
    }
    if (nextIdentity.studentId.length < 4) {
      setError("请填写正确的学号（至少 4 位）");
      return;
    }
    if (!file) {
      setError("请先选择或拍摄一张到场照片");
      return;
    }
    const fileError = validateImageFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadImage(file, "checkin");
      const result = await submitCheckin({
        ...nextIdentity,
        photoUrl: uploaded.url,
        activityId: activityId ? Number(activityId) : null,
        note: note.trim() || undefined,
      });
      rememberIdentity(nextIdentity);
      onIdentityChange(nextIdentity);
      setMessage(`打卡成功！${result.name} 已于 ${result.checkinDate} 完成今日拍照打卡，每人每天记录一次。`);
      setFile(null);
      setNote("");
      setActivityId("");
      setFileInputKey((value) => value + 1);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "打卡未能完成，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="panel-checkin"
      role="tabpanel"
      aria-labelledby="tab-checkin"
      className="border border-gold/40 bg-paper p-5 sm:p-7"
    >
      <div className="border-b border-gold/25 pb-5">
        <h2 className="font-serif text-2xl tracking-[0.1em]">拍照打卡</h2>
        <p className="mt-3 text-sm leading-7 text-muted">到场后拍一张照片作为凭证，可选关联当天的活动。每人每天打卡一次，提交即成功。</p>
      </div>

      {message && (
        <p role="status" className="mt-5 border border-mountain/40 bg-mountain/10 p-3 text-sm leading-6">{message}</p>
      )}
      {error && (
        <p role="alert" className="mt-5 border border-cinnabar/35 bg-cinnabar/5 p-3 text-sm leading-6 text-cinnabar">{error}</p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 max-w-xl space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="checkin-name" className="text-sm">姓名</label>
            <input
              id="checkin-name"
              name="name"
              value={identity.name}
              onChange={(event) => onIdentityChange({ ...identity, name: event.target.value })}
              required
              minLength={1}
              maxLength={30}
              autoComplete="name"
              className={inputClass}
              placeholder="请输入真实姓名"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="checkin-studentId" className="text-sm">学号</label>
            <input
              id="checkin-studentId"
              name="studentId"
              value={identity.studentId}
              onChange={(event) => onIdentityChange({ ...identity, studentId: event.target.value })}
              required
              minLength={4}
              maxLength={20}
              inputMode="numeric"
              autoComplete="off"
              className={inputClass}
              placeholder="请输入学号"
            />
          </div>
        </div>

        <PhotoField
          id="checkin-photo"
          label="到场照片"
          hint="支持 JPG、PNG、WebP，单张不超过 5MB；上传后会自动压缩并去除照片中的位置等拍摄信息。"
          fileName={file?.name ?? ""}
          previewUrl={previewUrl}
          inputKey={fileInputKey}
          onSelect={setFile}
        />

        <ActivitySelect id="checkin-activity" value={activityId} onChange={setActivityId} activities={activities} />

        <div>
          <label htmlFor="checkin-note" className="text-sm">备注（选填）</label>
          <textarea
            id="checkin-note"
            name="note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={300}
            rows={3}
            className="mt-2 w-full border border-gold/45 bg-paper px-3 py-2 text-sm outline-none focus:border-cinnabar"
            placeholder="例如：和 6:30 配速组一起绕操场十圈"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-12 w-full bg-cinnabar px-5 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "正在打卡…" : "提交打卡"}
        </button>
        <p className="text-xs leading-5 text-muted">学号是唯一身份标识，姓名需与首次登记一致；照片仅作为到场凭证，由负责人在后台查看。</p>
      </form>
    </section>
  );
}

function RunForm({
  identity,
  onIdentityChange,
  activities,
}: {
  identity: Identity;
  onIdentityChange: (identity: Identity) => void;
  activities: ActivityOption[];
}) {
  const { file, setFile, previewUrl } = useFilePreview();
  const [distanceText, setDistanceText] = useState("");
  const [minutesText, setMinutesText] = useState("");
  const [secondsText, setSecondsText] = useState("");
  const [runDate, setRunDate] = useState(() => todayInShanghai());
  const [activityId, setActivityId] = useState("");
  const [cadenceText, setCadenceText] = useState("");
  const [heartRateText, setHeartRateText] = useState("");
  const [caloriesText, setCaloriesText] = useState("");
  const [note, setNote] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const today = todayInShanghai();

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setError("");
    const nextIdentity = { name: identity.name.trim(), studentId: identity.studentId.trim() };
    if (nextIdentity.name.length === 0) {
      setError("请填写姓名");
      return;
    }
    if (nextIdentity.studentId.length < 4) {
      setError("请填写正确的学号（至少 4 位）");
      return;
    }
    const distanceKm = parsePositiveNumber(distanceText);
    if (distanceKm === null) {
      setError("请填写大于 0 的距离（公里）");
      return;
    }
    if (distanceKm > 200) {
      setError("单次距离不能超过 200 公里，请检查是否填错");
      return;
    }
    const durationSec = parseDuration(minutesText, secondsText);
    if (durationSec === null) {
      setError("请填写有效的用时：分钟与秒数需为非负整数，且总用时大于 0（秒数不超过 59）");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(runDate)) {
      setError("请选择跑步日期");
      return;
    }
    if (runDate > today) {
      setError("跑步日期不能晚于今天");
      return;
    }
    if (!file) {
      setError("请上传运动软件记录截图（必填）");
      return;
    }
    const fileError = validateImageFile(file);
    if (fileError) {
      setError(fileError);
      return;
    }

    const cadence = parseOptionalNumber(cadenceText);
    if (cadence === "invalid" || (cadence !== null && (!Number.isInteger(cadence) || cadence < 0 || cadence > 400))) {
      setError("步频请填写 0～400 的整数（步/分钟），不填可留空");
      return;
    }
    const heartRate = parseOptionalNumber(heartRateText);
    if (heartRate === "invalid" || (heartRate !== null && (!Number.isInteger(heartRate) || heartRate < 0 || heartRate > 300))) {
      setError("心率请填写 0～300 的整数（次/分钟），不填可留空");
      return;
    }
    const calories = parseOptionalNumber(caloriesText);
    if (calories === "invalid" || (calories !== null && (calories < 0 || calories > 20_000))) {
      setError("卡路里请填写 0～20000 的数值，不填可留空");
      return;
    }

    setSubmitting(true);
    try {
      const uploaded = await uploadImage(file, "run");
      const result = await submitRun({
        ...nextIdentity,
        distanceKm,
        durationSec,
        runDate,
        photoUrl: uploaded.url,
        activityId: activityId ? Number(activityId) : null,
        cadenceSpm: cadence,
        heartRateBpm: heartRate,
        caloriesKcal: calories,
        note: note.trim() || undefined,
      });
      rememberIdentity(nextIdentity);
      onIdentityChange(nextIdentity);
      setMessage(
        `提交成功，已即时上榜：${result.distanceKm} 公里，用时 ${formatDuration(result.durationSec)}，平均配速 ${formatPace(result.paceSecPerKm)}/公里。记录已计入累计跑量，状态为「待核验」，负责人会事后核验。`,
      );
      setDistanceText("");
      setMinutesText("");
      setSecondsText("");
      setCadenceText("");
      setHeartRateText("");
      setCaloriesText("");
      setNote("");
      setActivityId("");
      setFile(null);
      setFileInputKey((value) => value + 1);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : "里程提交未能完成，请稍后再试");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section
      id="panel-run"
      role="tabpanel"
      aria-labelledby="tab-run"
      className="border border-gold/40 bg-paper p-5 sm:p-7"
    >
      <div className="border-b border-gold/25 pb-5">
        <h2 className="font-serif text-2xl tracking-[0.1em]">提交里程</h2>
        <p className="mt-3 text-sm leading-7 text-muted">上传运动软件记录截图，填写距离与用时。提交即成功并立即计入排行榜，不设前置审核；截图作为凭证，由负责人事后核验。</p>
      </div>

      {message && (
        <p role="status" className="mt-5 border border-mountain/40 bg-mountain/10 p-3 text-sm leading-6">{message}</p>
      )}
      {error && (
        <p role="alert" className="mt-5 border border-cinnabar/35 bg-cinnabar/5 p-3 text-sm leading-6 text-cinnabar">{error}</p>
      )}

      <form onSubmit={handleSubmit} noValidate className="mt-6 max-w-xl space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="run-name" className="text-sm">姓名</label>
            <input
              id="run-name"
              name="name"
              value={identity.name}
              onChange={(event) => onIdentityChange({ ...identity, name: event.target.value })}
              required
              minLength={1}
              maxLength={30}
              autoComplete="name"
              className={inputClass}
              placeholder="请输入真实姓名"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="run-studentId" className="text-sm">学号</label>
            <input
              id="run-studentId"
              name="studentId"
              value={identity.studentId}
              onChange={(event) => onIdentityChange({ ...identity, studentId: event.target.value })}
              required
              minLength={4}
              maxLength={20}
              inputMode="numeric"
              autoComplete="off"
              className={inputClass}
              placeholder="请输入学号"
            />
          </div>
        </div>

        <div className="grid gap-5 sm:grid-cols-2">
          <div className="min-w-0">
            <label htmlFor="run-distance" className="text-sm">距离（公里）<span className="text-cinnabar"> *</span></label>
            <input
              id="run-distance"
              name="distanceKm"
              type="number"
              inputMode="decimal"
              min="0.01"
              max="200"
              step="0.01"
              value={distanceText}
              onChange={(event) => setDistanceText(event.target.value)}
              required
              className={inputClass}
              placeholder="例如 5.2"
            />
          </div>
          <div className="min-w-0">
            <label htmlFor="run-date" className="text-sm">跑步日期<span className="text-cinnabar"> *</span></label>
            <input
              id="run-date"
              name="runDate"
              type="date"
              max={today}
              value={runDate}
              onChange={(event) => setRunDate(event.target.value)}
              required
              className={inputClass}
            />
          </div>
        </div>

        <fieldset className="min-w-0">
          <legend className="text-sm">用时<span className="text-cinnabar"> *</span></legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <div className="min-w-0">
              <label htmlFor="run-minutes" className="text-xs text-muted">分钟</label>
              <input
                id="run-minutes"
                name="durationMinutes"
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                value={minutesText}
                onChange={(event) => setMinutesText(event.target.value)}
                required
                className={inputClass}
                placeholder="30"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="run-seconds" className="text-xs text-muted">秒</label>
              <input
                id="run-seconds"
                name="durationSeconds"
                type="number"
                inputMode="numeric"
                min="0"
                max="59"
                step="1"
                value={secondsText}
                onChange={(event) => setSecondsText(event.target.value)}
                className={inputClass}
                placeholder="15"
              />
            </div>
          </div>
        </fieldset>

        <PhotoField
          id="run-screenshot"
          label="运动软件记录截图"
          hint="必填：Keep、悦跑圈、Strava 等任意运动软件的本次记录截图。支持 JPG、PNG、WebP，单张不超过 5MB，上传后自动压缩并去除拍摄信息。"
          fileName={file?.name ?? ""}
          previewUrl={previewUrl}
          inputKey={fileInputKey}
          onSelect={setFile}
        />

        <details className="border border-gold/40 p-5" open={false}>
          <summary className="min-h-11 cursor-pointer list-none text-sm text-muted hover:text-cinnabar">选填数据（关联活动、步频、心率、卡路里、备注）</summary>
          <div className="mt-4 space-y-5">
            <ActivitySelect id="run-activity" value={activityId} onChange={setActivityId} activities={activities} />
            <div className="grid gap-5 sm:grid-cols-3">
              <div className="min-w-0">
                <label htmlFor="run-cadence" className="text-sm">步频（步/分）</label>
                <input
                  id="run-cadence"
                  name="cadenceSpm"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="400"
                  step="1"
                  value={cadenceText}
                  onChange={(event) => setCadenceText(event.target.value)}
                  className={inputClass}
                  placeholder="选填"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="run-heart-rate" className="text-sm">心率（次/分）</label>
                <input
                  id="run-heart-rate"
                  name="heartRateBpm"
                  type="number"
                  inputMode="numeric"
                  min="0"
                  max="300"
                  step="1"
                  value={heartRateText}
                  onChange={(event) => setHeartRateText(event.target.value)}
                  className={inputClass}
                  placeholder="选填"
                />
              </div>
              <div className="min-w-0">
                <label htmlFor="run-calories" className="text-sm">卡路里（千卡）</label>
                <input
                  id="run-calories"
                  name="caloriesKcal"
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="20000"
                  step="0.1"
                  value={caloriesText}
                  onChange={(event) => setCaloriesText(event.target.value)}
                  className={inputClass}
                  placeholder="选填"
                />
              </div>
            </div>
            <div>
              <label htmlFor="run-note" className="text-sm">备注（选填）</label>
              <textarea
                id="run-note"
                name="note"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={500}
                rows={3}
                className="mt-2 w-full border border-gold/45 bg-paper px-3 py-2 text-sm outline-none focus:border-cinnabar"
                placeholder="例如：操场节奏跑，后半程加速"
              />
            </div>
          </div>
        </details>

        <button
          type="submit"
          disabled={submitting}
          className="min-h-12 w-full bg-cinnabar px-5 text-sm text-paper transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "正在提交…" : "提交里程并上榜"}
        </button>
        <p className="text-xs leading-5 text-muted">配速由服务端根据距离与用时计算。信息不实或截图存疑的记录，负责人可在事后标记异常或下线；被下线的记录将退出排行榜。</p>
      </form>
    </section>
  );
}

export default function CheckinPage() {
  const [tab, setTab] = useState<Tab>("checkin");
  const [identity, setIdentity] = useState<Identity>(() => readRememberedIdentity());
  const { data: activityData } = useActivities("all");

  const activities: ActivityOption[] = (activityData?.items ?? [])
    .filter((activity) => activity.status !== "finished")
    .map((activity) => ({
      id: activity.id,
      label: `${activity.title} · ${formatActivityDate(activity.startAt)}`,
    }));

  const tabClass = (value: Tab) =>
    `min-h-11 border px-5 text-sm transition-colors ${
      tab === value
        ? "border-ink bg-ink text-paper"
        : "border-gold/40 bg-paper text-muted hover:border-cinnabar hover:text-cinnabar"
    }`;

  return (
    <SiteLayout>
      <section className="mx-auto max-w-[760px] px-5 py-10 md:px-6 md:py-14">
        <header className="border-b border-gold/30 pb-7">
          <p className="text-xs tracking-[0.24em] text-cinnabar">CHECK IN &amp; MILES</p>
          <h1 className="mt-3 font-serif text-3xl tracking-[0.12em] sm:text-4xl">打卡与里程</h1>
          <p className="mt-4 max-w-xl text-sm leading-7 text-muted">
            到场拍一张照，或上传运动软件截图记录今天的奔跑。提交即成功，拍照打卡每人每天一次，里程立即计入跑团排行榜。
          </p>
        </header>

        <div role="tablist" aria-label="打卡与里程分栏" className="mt-6 grid grid-cols-2 gap-2 sm:flex">
          <button
            id="tab-checkin"
            type="button"
            role="tab"
            aria-selected={tab === "checkin"}
            aria-controls="panel-checkin"
            onClick={() => setTab("checkin")}
            className={tabClass("checkin")}
          >
            拍照打卡
          </button>
          <button
            id="tab-run"
            type="button"
            role="tab"
            aria-selected={tab === "run"}
            aria-controls="panel-run"
            onClick={() => setTab("run")}
            className={tabClass("run")}
          >
            提交里程
          </button>
        </div>

        <div className="mt-5">
          {tab === "checkin" ? (
            <CheckinForm identity={identity} onIdentityChange={setIdentity} activities={activities} />
          ) : (
            <RunForm identity={identity} onIdentityChange={setIdentity} activities={activities} />
          )}
        </div>
      </section>
    </SiteLayout>
  );
}
