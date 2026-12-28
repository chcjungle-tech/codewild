import {Compass,Hourglass,Sparkles} from "lucide-react";
import {VowEmblem} from "./VowBrand";
import styles from "./VowWelcome.module.css";

const lights=[ [9,64,0],[18,37,2],[27,80,4],[37,24,1],[46,73,5],[58,18,3],[65,87,1],[74,45,4],[86,73,2],[92,29,5],[21,58,3],[79,17,0] ];

export default function VowWelcome(){
  return <main className={styles.welcome} data-vow-welcome="true">
    <div className={styles.atmosphere} aria-hidden="true"><div className={styles.mist}/>{lights.map(([left,top,delay],i)=><i key={i} className={styles.firefly} style={{left:`${left}%`,top:`${top}%`,animationDelay:`-${delay}s`,animationDuration:`${7+i%4}s`}}/>)}</div>
    <div className={styles.frame} aria-hidden="true"><i/><i/><i/><i/></div>
    <header className={styles.header}><span><Compass size={18} aria-hidden="true"/>VOW</span><p>A world beyond the ordinary</p></header>
    <section className={styles.brand} aria-labelledby="vow-welcome-title">
      <div className={styles.emblem}>
        <span className={styles.orbit} aria-hidden="true"/><span className={styles.north} aria-hidden="true">N</span>
        <VowEmblem className={styles.logo} decorative eager/>
      </div>
      <p className={styles.eyebrow}>Welcome to your next adventure</p>
      <h1 id="vow-welcome-title">VOW</h1>
      <p className={styles.name}>Voyage of Wilderness</p>
      <div className={styles.divider} aria-hidden="true"><span/><Sparkles size={15}/><span/></div>
      <span className={styles.soon}><Hourglass size={17} aria-hidden="true"/>Coming soon<span className={styles.statusLight} aria-hidden="true"/></span>
      <p className={styles.invitation}>The wilderness is calling.</p>
    </section>
    <footer className={styles.footer}><span>Explore. Question. Grow.</span><p>Your story is waiting to unfold.</p></footer>
  </main>;
}
