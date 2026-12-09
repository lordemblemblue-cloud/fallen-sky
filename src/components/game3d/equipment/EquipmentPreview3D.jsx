import { Component, useEffect, useRef, useState } from 'react';
import PlayerAvatarPreview from '@/components/onboarding/PlayerAvatarPreview';
import CreatorStage from '@/components/onboarding/CreatorStage';
import { creatorBody } from '@/components/onboarding/avatarCustomization';
import { useGameAvatar } from '../useGameAvatar';

// The 3D viewer fails on its own (a renderer the browser will not give yet, a model that cannot load): the Character,
// Equipment and Appearance pages around it stay usable, and the viewer offers a retry. Before (owner 2026-12-07), a
// viewer that could not start took the whole page down with it ("doesn't load up").
export class PreviewBoundary extends Component {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.warn('[Game3D] character preview failed:', error?.message || error); }
  render() {
    if (!this.state.failed) return <PreviewAttempt key={this.state.attempt}>{this.props.children}</PreviewAttempt>;
    return <div role="status" data-preview-failed style={{
      position:'absolute',inset:0,display:'grid',placeItems:'center',alignContent:'center',gap:8,
      color:'rgba(255,255,255,.72)',fontSize:12,textAlign:'center',padding:12,
    }}>
      <span>Character model unavailable</span>
      <button type="button" onClick={() => this.setState(({ attempt }) => ({ failed: false, attempt: attempt + 1 }))}
        style={{padding:'5px 12px',borderRadius:6,border:'1px solid rgba(255,226,163,.6)',
          background:'rgba(20,27,36,.8)',color:'#ffe2a3',cursor:'pointer'}}>Retry</button>
    </div>;
  }
}
// a fresh mount per retry
const PreviewAttempt = ({ children }) => children;

// Appearance and Character Services use the same inventory-owned appearance
// and the SAME fused-body renderer as the avatar creator. An offscreen service
// panel must not consume another WebGL context on a phone.
export default function EquipmentPreview3D() {
  const config = useGameAvatar();
  const body = creatorBody(config);
  const mount = useRef(null);
  const [visible, setVisible] = useState(() => typeof IntersectionObserver === 'undefined');
  const [loadError, setLoadError] = useState('');
  const modelWarnings=config.game3d_armor_visual_warnings||[];
  const visualError=loadError||modelWarnings.join(' · ');
  useEffect(() => {
    const host = mount.current;
    if (!host) return undefined;
    if (typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver((entries) => {
      const entry = entries[0];
      setVisible(Boolean(entry?.isIntersecting && entry.intersectionRatio > 0));
    }, { threshold: 0.01, rootMargin: '40px' });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  useEffect(() => { setLoadError(''); }, [config.model_url, config.creator_body]);

  return (
    <div ref={mount} data-game3d-armor-preview
      style={{position:'relative',width:'100%',height:'100%',minHeight:0}}>
      {visible && <PreviewBoundary>{body
        ? <CreatorStage key={body.id} progressionCharacterId={null} config={config} shot="body" livingIdle={false}
            onCustomizationState={(state) => setLoadError(state?.error || '')} />
        : <PlayerAvatarPreview progressionCharacterId={null} config={config}
            modelUrlOverride={config.model_url} orbit controls="compact" />}</PreviewBoundary>}
      {visible && visualError && (
        <div role="status" style={{
          position:'absolute',bottom:8,left:8,right:8,padding:7,
          borderRadius:6,background:'rgba(20,27,36,.90)',color:'#ffd9aa',
          fontSize:11,textAlign:'center',pointerEvents:'none',
        }}>Equipped armor visuals: {visualError}</div>
      )}
    </div>
  );
}
