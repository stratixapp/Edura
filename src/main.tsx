import {Intro} from './components/Intro'
import React, {lazy, Suspense, useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {BrowserRouter, Routes, Route, Navigate, Outlet, useLocation, useNavigate} from 'react-router-dom'
import {AuthProvider, useAuth} from './auth/AuthProvider'
import {ProfileProvider, useProfile} from './profile/ProfileProvider'
import {Welcome, Login, Signup, Verify, Forgot, Reset} from './pages/Auth'
import {Onboarding} from './pages/Onboarding'
import {ProfilePage} from './pages/ProfilePage'
import {EditProfile} from './pages/EditProfile'
import {Home} from './pages/Home'
import {RealtimeLayout} from './components/RealtimeLayout'
import {AppLayout} from './components/AppLayout'
import './styles.css'
import './premium.css'
import {applyWall} from './lib/wallpaper'
applyWall()
import {ErrorBoundary} from './components/ErrorBoundary'
import {initNative} from './native/shell'
import {isConfigured} from './lib/supabase'
import {SetupHelp} from './components/SetupHelp'
const L = (f: () => Promise<Record<string, any>>, n: string) => lazy(() => f().then(m => ({default: m[n]}))) // eslint-disable-line
const Hub = L(() => import('./pages/Hub'), 'Hub')
const Help = L(() => import('./pages/Help'), 'Help')
const Saved = L(() => import('./pages/Saved'), 'Saved')
const Create = L(() => import('./pages/Create'), 'Create')
const NewSpark = L(() => import('./pages/NewSpark'), 'NewSpark')
const PostPage = L(() => import('./pages/PostPage'), 'PostPage')
const PublicProfile = L(() => import('./pages/PublicProfile'), 'PublicProfile')
const Groups = L(() => import('./pages/Groups'), 'Groups')
const GroupPage = L(() => import('./pages/GroupPage'), 'GroupPage')
const CreateGroup = L(() => import('./pages/CreateGroup'), 'CreateGroup')
const Notes = L(() => import('./pages/Notes'), 'Notes')
const UploadNote = L(() => import('./pages/UploadNote'), 'UploadNote')
const Classes = L(() => import('./pages/Classes'), 'Classes')
const ClassPage = L(() => import('./pages/ClassPage'), 'ClassPage')
const CreateClass = L(() => import('./pages/CreateClass'), 'CreateClass')
const Messages = L(() => import('./pages/Messages'), 'Messages')
const Chat = L(() => import('./pages/Chat'), 'Chat')
const Notifications = L(() => import('./pages/Notifications'), 'Notifications')
const VoiceRoom = L(() => import('./pages/VoiceRoom'), 'VoiceRoom')
const Settings = L(() => import('./pages/Settings'), 'Settings')
const Moderation = L(() => import('./pages/Moderation'), 'Moderation')
const Legal = L(() => import('./pages/Legal'), 'Legal')
const DeleteAccount = L(() => import('./pages/DeleteAccount'), 'DeleteAccount')
const AccountDeleted = L(() => import('./pages/DeleteAccount'), 'AccountDeleted')
const Search = L(() => import('./pages/Search'), 'Search')
const Discover = L(() => import('./pages/Discover'), 'Discover')
const MfaChallenge = L(() => import('./pages/Mfa'), 'MfaChallenge')
const Splash = () => <div className="center"><b className="logo">EDURA</b></div>
function Private() {
  const a = useAuth(); const p = useProfile(); const {pathname} = useLocation()
  if (a.loading || (a.session && (!a.mfaReady || p.loading))) return <Splash/>
  if (!a.session) return <Navigate to="/login" replace/>
  if (a.needsMfa) return <Navigate to="/mfa" replace/>
  if (p.error || !p.profile) return <main className="page"><h1>Something went wrong.</h1><p className="mut">Check your connection and try again.</p><button className="btn" onClick={() => p.refresh()}>Try again</button></main>
  if (!p.profile.onboarded && pathname !== '/onboarding') return <Navigate to="/onboarding" replace/>
  if (p.profile.onboarded && pathname === '/onboarding') return <Navigate to="/" replace/>
  return <Outlet/>
}
function NativeBridge() { const nav = useNavigate(); useEffect(() => { let off = () => {}; initNative(to => nav(to)).then(f => { off = f }); return () => off() }, [nav]); return null }
function Public() { const {session, loading} = useAuth(); if (loading) return null; return session ? <Navigate to="/" replace/> : <Outlet/> }
createRoot(document.getElementById('root')!).render(
  !isConfigured ? <SetupHelp/> : <React.StrictMode><AuthProvider><ProfileProvider><ErrorBoundary><><Intro/><BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '') || '/'}><NativeBridge/><Suspense fallback={<Splash/>}><Routes>
    <Route element={<Public/>}><Route path="/welcome" element={<Welcome/>}/><Route path="/login" element={<Login/>}/><Route path="/signup" element={<Signup/>}/><Route path="/verify" element={<Verify/>}/><Route path="/forgot" element={<Forgot/>}/></Route>
    <Route path="/reset" element={<Reset/>}/><Route path="/mfa" element={<MfaChallenge/>}/><Route path="/account-deleted" element={<AccountDeleted/>}/>
    <Route element={<Private/>}><Route path="/onboarding" element={<Onboarding/>}/><Route element={<RealtimeLayout/>}><Route path="/chat/:id" element={<Chat/>}/><Route element={<AppLayout/>}><Route path="/" element={<Home/>}/><Route path="/hub" element={<Hub/>}/><Route path="/help" element={<Help/>}/><Route path="/saved" element={<Saved/>}/><Route path="/notes" element={<Notes/>}/><Route path="/notes/new" element={<UploadNote/>}/><Route path="/classes" element={<Classes/>}/><Route path="/classes/new" element={<CreateClass/>}/><Route path="/classes/:id" element={<ClassPage/>}/><Route path="/groups" element={<Groups/>}/><Route path="/groups/new" element={<CreateGroup/>}/><Route path="/groups/:id" element={<GroupPage/>}/><Route path="/groups/:id/voice" element={<VoiceRoom/>}/><Route path="/messages" element={<Messages/>}/><Route path="/search" element={<Search/>}/><Route path="/discover" element={<Discover/>}/><Route path="/settings" element={<Settings/>}/><Route path="/settings/delete" element={<DeleteAccount/>}/><Route path="/moderation" element={<Moderation/>}/><Route path="/legal/:doc" element={<Legal/>}/><Route path="/notifications" element={<Notifications/>}/><Route path="/create" element={<Create/>}/><Route path="/spark/new" element={<NewSpark/>}/><Route path="/post/:id" element={<PostPage/>}/><Route path="/u/:username" element={<PublicProfile/>}/><Route path="/profile" element={<ProfilePage/>}/><Route path="/profile/edit" element={<EditProfile/>}/></Route></Route></Route>
    <Route path="*" element={<Navigate to="/welcome" replace/>}/>
  </Routes></Suspense></BrowserRouter></></ErrorBoundary></ProfileProvider></AuthProvider></React.StrictMode>)
