import { useEffect, useRef, useState } from 'react'

export function useAudioRecorder() {
  const resources = useRef<{ recorder?: MediaRecorder; stream?: MediaStream }>({})
  const request = useRef(0)
  const [state, setState] = useState<'idle' | 'requesting' | 'recording' | 'finishing'>('idle')
  const [clip, setClip] = useState<Blob>()
  const [error, setError] = useState('')

  useEffect(() => {
    return () => {
      request.current += 1
      const { recorder, stream } = resources.current
      if (recorder && recorder.state !== 'inactive') recorder.stop()
      stream?.getTracks().forEach(track => track.stop())
    }
  }, [])

  async function start() {
    const id = ++request.current
    setError('')
    setState('requesting')
    try {
      if (!navigator.mediaDevices || !window.MediaRecorder) throw new Error('浏览器不支持录音。')
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (id !== request.current) {
        stream.getTracks().forEach(track => track.stop())
        return
      }
      resources.current.stream = stream
      const recorder = new MediaRecorder(stream)
      resources.current.recorder = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = () => {
        stream.getTracks().forEach(track => track.stop())
        if (id !== request.current) return
        resources.current = {}
        if (chunks.length) setClip(new Blob(chunks, { type: recorder.mimeType }))
        else setError('录音内容为空，请重试。')
        setState('idle')
      }
      recorder.onerror = () => {
        if (id === request.current) setError('录音失败，请重试。')
      }
      recorder.start()
      setClip(undefined)
      setState('recording')
    } catch {
      resources.current.stream?.getTracks().forEach(track => track.stop())
      resources.current = {}
      if (id !== request.current) return
      setState('idle')
      setError('无法使用麦克风，请检查浏览器权限和设备。')
    }
  }

  function stop() {
    const { recorder } = resources.current
    if (recorder?.state === 'recording') {
      setState('finishing')
      recorder.stop()
    }
  }

  function reset() {
    request.current += 1
    const { recorder, stream } = resources.current
    if (recorder?.state === 'recording') recorder.stop()
    stream?.getTracks().forEach(track => track.stop())
    resources.current = {}
    setClip(undefined)
    setError('')
    setState('idle')
  }

  return { state, clip, error, start, stop, reset }
}
