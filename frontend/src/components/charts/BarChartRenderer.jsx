import React from 'react'
import { Bar } from 'react-chartjs-2'
import './chartSetup'

export default function BarChartRenderer(props) {
  return <Bar {...props} />
}
