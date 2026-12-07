import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "@fontsource-variable/noto-sans-kr/index.css";
import "@fontsource-variable/noto-serif-kr/index.css";
import "@fontsource/nanum-gothic/400.css";
import "@fontsource/nanum-gothic/700.css";
import "@fontsource/nanum-gothic/800.css";
import "@fontsource/nanum-myeongjo/400.css";
import "@fontsource/nanum-myeongjo/700.css";
import "@fontsource/nanum-myeongjo/800.css";
import "./index.css";
import "./views/course-studio.css";
import "./views/design-maker.css";
import "./components/workspace-expand.css";
import "./components/design-handoff.css";

createRoot(document.getElementById("root")!).render(<App />);


