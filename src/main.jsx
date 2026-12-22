import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import Particles from './Particles.jsx';
import './styles.css';
createRoot(document.getElementById('root')).render(<><Particles /><App /></>);
