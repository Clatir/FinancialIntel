/** The system's Polish voice for the briefing read aloud (D49): the Pulpit's button and the hint in the settings. */
import { useEffect, useState } from 'react'

/** Is there a Polish voice of the system (T7)? null = the voices are not listed yet (Chromium lists them a moment later). */
function polishVoiceNow(): boolean | null {
  const synth = window.speechSynthesis
  if (!synth) return false
  const voices = synth.getVoices()
  return voices.length ? voices.some((v) => v.lang.toLowerCase().startsWith('pl')) : null
}

/** The Polish voice of the system, followed as the system lists its voices; none after 2 s = none at all. */
export function usePolishVoice(): boolean | null {
  const [has, setHas] = useState<boolean | null>(polishVoiceNow)
  useEffect(() => {
    const synth = window.speechSynthesis
    if (!synth) return
    const update = () => {
      const now = polishVoiceNow()
      if (now != null) setHas(now)
    }
    synth.addEventListener('voiceschanged', update)
    update()
    // A system without any voice may never send the event.
    const timer = setTimeout(() => setHas((h) => h ?? false), 2000)
    return () => {
      synth.removeEventListener('voiceschanged', update)
      clearTimeout(timer)
    }
  }, [])
  return has
}
