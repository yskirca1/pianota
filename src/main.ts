import '@fontsource/atkinson-hyperlegible-next/400.css';
import '@fontsource/atkinson-hyperlegible-next/700.css';
import '@fontsource/atkinson-hyperlegible-mono/400.css';
import '@fontsource/atkinson-hyperlegible-mono/700.css';
import './ui/style.css';
import { startApp } from './ui/screens';

startApp(document.querySelector<HTMLDivElement>('#app')!);
