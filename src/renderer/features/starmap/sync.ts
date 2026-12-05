/**
 * The goals of the chosen ICTTJ scenario kept as the ship's records (`shared/calc/goals.ts`): followed on every change
 * of the ICTTJ folder or of the choice, in the main window only, never in a read-only folder. With no scenario chosen
 * yet, the one changed last in ICTTJ is chosen once and kept (D84 C3).
 *
 * The phone (1.24.0, IP24 – T607): `ready` – its copy of now (a sync since it came to the front, ICTTJ's folder read);
 * `choose: false` – the scenario is a computer's choice: none chosen yet – nothing followed here (the goals and fi.json as
 * they are). A copy of ICTTJ older than what a goal follows changes nothing (`syncIctjGoals`).
 */
import { useEffect } from 'react'
import { syncIctjGoals } from '@shared/calc/goals'
import { chosenForecast, type IctjSnapshot } from '@shared/ictj'
import { addRecords, replaceRecords, updateSettings, useData, writesInBackground } from '../../store/data'
import { useIctj } from '../../store/ictj'
import { usePresence } from '../../store/presence'

/**
 * One pass of the following (the hook's effect; a test calls it): the window's records and fi.json as they are now. True –
 * something written (the scenario remembered, goals added or changed).
 */
export function followIctjGoals(snap: IctjSnapshot, { choose = true }: { choose?: boolean } = {}): boolean {
  const state = useData.getState()
  // Checked again as it runs (T301): changes being written since the render hold it.
  if (snap.status !== 'ok' || !writesInBackground(state)) return false
  const forecastId = state.fi?.settings.ictj.forecastId ?? null
  if (!choose && !forecastId) return false
  const chosen = chosenForecast(snap.forecasts, forecastId)
  // The scenario is remembered the first time (D84 C3): editing another one in ICTTJ never switches the goals.
  const remember = !forecastId && !!chosen
  if (remember)
    updateSettings((f) => (f.settings.ictj.forecastId ? f : { ...f, settings: { ...f.settings, ictj: { ...f.settings.ictj, forecastId: chosen.id } } }), { background: true })
  const list = Object.values(state.records.goals).map((e) => e.record)
  const { add, update } = syncIctjGoals(chosen, list, new Date().toISOString())
  if (add.length) addRecords('goals', add)
  if (update.length) replaceRecords('goals', update)
  return remember || add.length > 0 || update.length > 0
}

export function useIctjGoalSync({ ready: extra = true, choose = true }: { ready?: boolean; choose?: boolean } = {}): void {
  const snap = useIctj((s) => s.snap)
  const forecastId = useData((s) => s.fi?.settings.ictj.forecastId ?? null)
  const goals = useData((s) => s.records.goals)
  // A computer only in the tray writes nothing in the background (D86).
  const inUse = usePresence((s) => s.inUse)
  const ready = useData(writesInBackground) && inUse && extra
  // Followed again on every change of the folder, of the choice or of the goals.
  useEffect(() => {
    if (ready) followIctjGoals(snap, { choose })
  }, [snap, forecastId, goals, ready, choose])
}
