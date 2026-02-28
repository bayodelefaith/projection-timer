import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter, Routes, Route } from 'react-router-dom'
import Controller from './Controller'
import Display from './Display'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <BrowserRouter>
    <Routes>
      <Route path="/" element={<Controller />} />
      <Route path="/display" element={<Display />} />
    </Routes>
  </BrowserRouter>
)
