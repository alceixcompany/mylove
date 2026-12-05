import { adminDb } from '@/lib/firebaseAdmin';
import { FieldValue } from 'firebase-admin/firestore';
import Hero from '@/components/Hero/Hero';
import Timeline from '@/components/Timeline/Timeline';
import Guestbook from '@/components/Guestbook/Guestbook';
import RSVP from '@/components/RSVP/RSVP';
import Venue from '@/components/Venue/Venue';
import Gallery from '@/components/Gallery/Gallery';
import MusicPlayer from '@/components/MusicPlayer/MusicPlayer';
import FloatingHearts from '@/components/FloatingHearts/FloatingHearts';
import ProtectionGate from '@/components/ProtectionGate/ProtectionGate';
import styles from '../page.module.css';
import { notFound } from 'next/navigation';

export const runtime = 'nodejs';

export default async function CouplePage({ params }) {
    const { slug } = await params;

    const querySnapshot = await adminDb
        .collection("pages")
        .where("urlSlug", "==", slug)
        .limit(1)
        .get();

    if (querySnapshot.empty) {
        notFound();
    }

    const pageDoc = querySnapshot.docs[0];
    const userData = pageDoc.data();

    if (!userData.userId) {
        notFound();
    }

    const ownerSnap = await adminDb.collection("users").doc(userData.userId).get();
    const ownerData = ownerSnap.exists ? ownerSnap.data() : {};

    if (ownerData.paid !== true || userData.isLive === false) {
        notFound();
    }

    // Background hit tracking
    try {
        await pageDoc.ref.update({
            hits: FieldValue.increment(1)
        });
    } catch (e) {
        console.error("Hit tracking error:", e);
    }

    const ALL_SECTIONS = ['Hero', 'Timeline', 'Venue', 'Gallery', 'Guestbook', 'RSVP', 'Music'];
    const savedOrder = Array.isArray(userData.sectionOrder) && userData.sectionOrder.length ? userData.sectionOrder : ALL_SECTIONS;
    const sectionOrder = [...new Set([...savedOrder, ...ALL_SECTIONS])];
    // Panelde kapatılan bölümler sayfada gösterilmez (eski kayıtlarda alan yoksa hepsi açık).
    const visibleSections = Array.isArray(userData.visibleSections) ? userData.visibleSections : ALL_SECTIONS;
    const isVisible = (id) => visibleSections.includes(id);

    // Data helpers
    const venueData = userData.venue || {
        name: "Henüz Belirtilmedi",
        address: "Adres girilmemiş",
        time: "Zaman girilmemiş",
        imageUrl: "https://images.unsplash.com/photo-1541432901042-2d8bd64b4a9b?q=80&w=1000&auto=format&fit=crop"
    };

    const renderSection = (id) => {
        switch (id) {
            case 'Hero': return <Hero key={id} title={userData.heroTitle} subtitle={userData.heroSubtitle} imageUrl={userData.heroImage} quote={userData.heroQuote} countdownDate={userData.countdownDate} countdownTitle={userData.countdownTitle} />;
            case 'Timeline': return <Timeline key={id} title={userData.timelineTitle} subtitle={userData.timelineSubtitle} events={userData.storyEvents || []} />;
            case 'Venue': return <Venue key={id} name={venueData.name} address={venueData.address} time={venueData.time} imageUrl={venueData.imageUrl} />;
            case 'Gallery': return <Gallery key={id} title={userData.galleryTitle} subtitle={userData.gallerySubtitle} images={userData.galleryImages} />;
            case 'Guestbook': return <Guestbook key={id} title={userData.guestbookTitle} subtitle={userData.guestbookSubtitle} initialMessages={userData.guestMessages || []} />;
            case 'RSVP': return <RSVP
                key={id}
                title={userData.rsvpTitle}
                subtitle={userData.rsvpSubtitle}
                yesOption={userData.rsvpYesOption}
                noOption={userData.rsvpNoOption}
                optionsTitle={userData.rsvpOptionsTitle}
                options={userData.rsvpOptions}
            />;
            default: return null;
        }
    };

    const content = (
        <main className={styles.mainContainer}>
            <FloatingHearts />

            {sectionOrder.filter(id => id !== 'Music' && isVisible(id)).map(id => renderSection(id))}

            <footer className={styles.footer}>
                <p className={styles.footerBrand}>{userData.footerBrand || "Sonsuz Aşk"}</p>
                <div className={styles.footerSymbol}>∞</div>
                <p className={styles.footerText}>HİKAYEMİZİN BİR PARÇASI OLDUĞUN İÇİN TEŞEKKÜRLER</p>
            </footer>

            {isVisible('Music') && <MusicPlayer
                songTitle={userData.songTitle || "Bizim Şarkımız"}
                artistName={userData.artistName || "Sizin Şarkınız"}
                thumbnailUrl={userData.musicThumb || "/images/music-thumb.png"}
                songUrl={userData.songUrl}
            />}
        </main>
    );

    if (userData.isProtected && userData.protectionQuestion && userData.protectionAnswer) {
        return (
            <ProtectionGate
                question={userData.protectionQuestion}
                answer={userData.protectionAnswer}
            >
                {content}
            </ProtectionGate>
        );
    }

    return content;
}
