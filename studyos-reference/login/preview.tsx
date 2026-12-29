import { useState } from 'react'
import {createRoot} from 'react-dom/client'
import {StudyOSLogin} from './StudyOSLogin'
const unavailable = async () => { throw new Error('Preview only') }
function Preview(){
  const [dark,setDark] = useState(document.documentElement.classList.contains('dark'))
  return <StudyOSLogin dark={dark} onToggleTheme={() => { document.documentElement.classList.toggle('dark',!dark);setDark(!dark) }}
    previewOnly onSignIn={unavailable} onGoogle={unavailable} registerHref="#register" resetHref="#reset"/>
}
createRoot(document.getElementById('root')!).render(<Preview/>)
