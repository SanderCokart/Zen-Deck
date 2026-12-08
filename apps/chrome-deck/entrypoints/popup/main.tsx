import { render } from "preact";
import { App, IN_OVERLAY } from "./App";
import "./style.css";

if (IN_OVERLAY) document.documentElement.dataset.overlay = "";

render(<App />, document.getElementById("app")!);
