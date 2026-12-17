import './style.css'
import { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, Database, LayoutDashboard, List, SearchX, ServerCrash } from 'lucide-react'
import { useDashboard } from './useDashboard'
import { day } from './format'
import { Controls } from './components/Controls'
import { Cards, Charts } from './components/Charts'
import { Attention, Quality, Services } from './components/Services'

function App() {
  const { result, failure, pending, filters, update, reset, retry } = useDashboard()
  const [quality, setQuality] = useState(false)
  const [section, setSection] = useState('overview')
  const hasData = !!result?.summary.observations && !failure
  function select(name: string) {
    update({service: [name], search: ''})
    setSection('overview')
    window.scrollTo({top: 0})
  }

  return <>
    <header>
      <div className="wrap top">
        <a className="brand" href="#overview" onClick={() => { reset(); setSection('overview') }}>
          <span><Activity size={24} strokeWidth={2.5} /></span>OpsPulse
        </a>
        <nav aria-label="Main">
          <a href="#overview" aria-current={section === 'overview' ? 'page' : undefined}
            onClick={() => setSection('overview')}><LayoutDashboard />Overview</a>
          {hasData && <a href="#services" aria-current={section === 'services' ? 'page' : undefined}
            onClick={() => setSection('services')}><List />Services</a>}
        </nav>
        {result && <div className="top-right">
          {result.metadata.demo && <strong className="demo">Demo data</strong>}
          <button className="quality" onClick={() => setQuality(true)}>
            <Database />Data quality <span className="badge">{result.data_quality.findings.length}</span>
          </button>
        </div>}
      </div>
    </header>
    <main id="overview" className="wrap" aria-busy={pending}>
      <div className="heading">
        <div><h1>Operations overview</h1>
          {result && <p>{result.services.length} {result.services.length === 1 ? 'service' : 'services'}
            <span>·</span>Data through {day(result.metadata.end, true)}
            {pending && <span role="status">Updating…</span>}</p>}
        </div>
        {result && <Controls meta={result.metadata} {...{filters, update, reset}} />}
      </div>
      {failure ? <section className="panel empty" role="alert"><ServerCrash />
        <h2>Couldn’t load the dashboard</h2><p>{failure}</p>
        <button className="primary" disabled={pending} onClick={retry}>
          {pending ? 'Retrying…' : 'Try again'}
        </button></section> :
        !result ? <div className="loading" role="status"><p>Loading service data…</p>
          <div className="panel h-40" /><div className="panel h-72" /></div> :
        !hasData ? <section className="panel empty"><SearchX /><h2>No observations found</h2>
          <p>Try a different service, search term or date range.</p>
          <button className="primary" onClick={reset}>Reset filters</button></section> :
        <div className="dashboard">
          <Cards data={result} />
          <Attention data={result} select={select} />
          <Charts data={result} />
          <Services data={result} select={select} />
        </div>}
      {quality && result && <Quality data={result} close={() => setQuality(false)} />}
    </main>
  </>
}

createRoot(document.getElementById('root')!).render(<App />)
