import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Provider } from "react-redux";
import { Toaster } from "react-hot-toast";
import App from "./App";
import { store } from "./redux/store";
import { fetchMe } from "./redux/slices/authSlice";
import "./styles.css";

void store.dispatch(fetchMe());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrowserRouter>
        <App />
        <Toaster position="top-center" containerStyle={{ top: 64 }} />
      </BrowserRouter>
    </Provider>
  </React.StrictMode>,
);
