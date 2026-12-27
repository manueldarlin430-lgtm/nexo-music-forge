import {createRoot} from 'react-dom/client';
import App from './App.tsx'; import { PersonalCodeGate } from './components/PersonalCode.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(<PersonalCodeGate><App /></PersonalCodeGate>);
