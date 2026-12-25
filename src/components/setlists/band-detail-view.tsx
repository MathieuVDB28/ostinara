"use client";

import Image from "next/image";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { SetlistCard } from "./setlist-card";
import { CreateSetlistModal } from "./create-setlist-modal";
import { InviteMemberModal } from "./invite-member-modal";
import { StartJamModal } from "@/components/jam/start-jam-modal";
import { CreateRehearsalModal } from "@/components/rehearsals/create-rehearsal-modal";
import { CreateRehearsalPollModal } from "@/components/rehearsals/create-rehearsal-poll-modal";
import { RehearsalPollsSection } from "@/components/rehearsals/rehearsal-polls-section";
import { RehearsalCard } from "@/components/rehearsals/rehearsal-card";
import { RehearsalCalendar } from "@/components/rehearsals/rehearsal-calendar";
import { BandRehearsalJournal } from "@/components/rehearsals/band-rehearsal-journal";
import { BandMemberPoste } from "./band-member-poste";
import { BandRehearsalNotifications } from "./band-rehearsal-notifications";
import { BandSetlistNotifications } from "./band-setlist-notifications";
import { BandChatPanel } from "@/components/rehearsals/band-chat-panel";
import { useBandChat } from "@/lib/hooks/use-band-chat";
import { BandTransfer } from "./band-transfer";
import { BandRepertoireSection } from "@/components/repertoire/band-repertoire-section";
import { BandRecordingsSection } from "@/components/recordings/band-recordings-section";
import { BandCashSection } from "@/components/cash/band-cash-section";
import type { BandCash } from "@/lib/actions/band-cash";
import { BandConcertsSection } from "@/components/concerts/band-concerts-section";
import { BandPublicPageCard, BandPublicPageIntro } from "@/components/concerts/band-public-page-card";
import { OfferSeatButton } from "./offer-seat-button";
import { ChatSheet } from "@/components/ui/chat-sheet";
import { BAND_MAX_MEMBERS, type BandStatus } from "@/lib/band-access";
import { bandLineup } from "@/lib/instruments";
import { useIntlLocale } from "@/i18n/intl-locale";
import type {
  BandRehearsalJournal as RehearsalJournal,
  BandWithMembers,
  SetlistWithDetails,
  RehearsalWithDetails,
  JamSessionWithDetails,
  BandMessageWithProfile,
  RehearsalPoll,
  BandConcert,
  BandRecordingListItem,
  BandSongListItem,
} from "@/types";
import { Icon } from "@/components/ui/icon";
import { pricingHref } from "@/lib/usage-features";

interface BandDetailViewProps {
  band: BandWithMembers;
  setlists: SetlistWithDetails[];
  rehearsals: RehearsalWithDetails[];
  journal: RehearsalJournal;
  activeJam: JamSessionWithDetails | null;
  /** Les sondages de dates encore ouverts. */
  polls: RehearsalPoll[];
  /** Le repertoire du groupe, par titre. */
  repertoire: BandSongListItem[];
  /** Demos et enregistrements, du plus recent au plus ancien. */
  recordings: BandRecordingListItem[];
  /** Les concerts (setlists datees), du plus ancien au plus recent. */
  concerts: BandConcert[];
  /** La caisse ; null si elle n'a pas pu etre lue. */
  cash: BandCash | null;
  currentUserId: string;
  /** Le chat general du groupe : les derniers messages, pour le plan Band. */
  messages: BandMessageWithProfile[];
  status: BandStatus;
  graceEndsAt: string | null;
  canOfferSeat: boolean;
  seatInvitedIds: string[];
  /** Ouvrir le chat a l'arrivee (lien d'une notification de message). */
  openChat?: boolean;
}

/**
 * Le detail d'un groupe : tout ce que le groupe possede, sur une pile
 * plutot que derriere une quatrieme barre d'onglets.
 */
const CHIP =
  "inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-full border border-border px-3.5 text-[13px] font-semibold transition-colors hover:bg-accent";
const SECTION_TITLE =
  "font-display text-[13px] font-extrabold uppercase tracking-[0.1em] text-muted-foreground";

export function BandDetailView({
  band,
  setlists,
  rehearsals,
  journal,
  activeJam,
  polls,
  repertoire,
  recordings,
  concerts,
  cash,
  currentUserId,
  messages,
  status,
  graceEndsAt,
  canOfferSeat,
  seatInvitedIds,
  openChat = false,
}: BandDetailViewProps) {
  const t = useTranslations("setlists.band");
  const te = useTranslations("enums");
  const tp = useTranslations("rehearsals.poll");
  const intlLocale = useIntlLocale();
  const router = useRouter();
  const [showInvite, setShowInvite] = useState(false);
  const [showCreateSetlist, setShowCreateSetlist] = useState(false);
  const [showCreateRehearsal, setShowCreateRehearsal] = useState(false);
  const [showCreatePoll, setShowCreatePoll] = useState(false);
  const [showJam, setShowJam] = useState(false);
  // Ouvert d'office depuis la notification d'un message (?chat=1).
  const [showChat, setShowChat] = useState(openChat && status !== "read_only");
  const [rehearsalView, setRehearsalView] = useState<"list" | "calendar">("list");

  const handleRefresh = () => router.refresh();
  const isOwner = band.owner_id === currentUserId;
  const myMembership = band.members.find((member) => member.user_id === currentUserId);
  // Le fil du chat vit ici, pas dans la feuille : il reste a jour chat ferme.
  const chat = useBandChat({ bandId: band.id, initialMessages: messages });
  const myRole = myMembership?.role;
  const isAdmin = isOwner || myRole === "owner" || myRole === "admin";
  const lineup = bandLineup(band.members, te);
  const readOnly = status === "read_only";
  const canInvite = isAdmin && !readOnly && band.members.length < BAND_MAX_MEMBERS;
  const ownerName = band.owner?.display_name || band.owner?.username || "";

  const upcomingRehearsals = rehearsals.filter(
    (rehearsal) =>
      rehearsal.status === "scheduled" && new Date(rehearsal.date) >= new Date()
  );

  const initials = band.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("");

  /*
   * Le groupe, style Fanzine (docs/refonte-ui.md) : le nom en capitales
   * condensees comme sur une affiche, les actions en puces, les sections
   * et les membres en lignes a filets. Le jam en cours reste en tete : c'est
   * la seule chose urgente de l'ecran, et le seul bouton ambre.
   */
  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <Link
          href="/commu/groupes"
          className="-ml-1 mb-3 inline-flex min-h-[36px] items-center gap-1 rounded-lg px-1 text-sm font-semibold text-muted-foreground transition-colors hover:text-foreground"
        >
          <Icon name="chevron_left" className="h-4 w-4" strokeWidth={2.25} />
          {t("bands")}
        </Link>

        <div className="flex items-end gap-4">
          {band.cover_url ? (
            <Image
              src={band.cover_url}
              alt=""
              className="h-[72px] w-[72px] shrink-0 rounded-[4px] object-cover"
              width={72}
              height={72}
            />
          ) : (
            <span
              aria-hidden="true"
              className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-[4px] bg-secondary font-display text-3xl font-extrabold uppercase"
            >
              {initials}
            </span>
          )}
          <h1 className="min-w-0 flex-1 text-balance font-display text-[44px] font-extrabold uppercase leading-[0.88]">
            {band.name}
          </h1>
        </div>
        {band.description && (
          <p className="mt-2 font-serif text-[15px] italic text-muted-foreground">{band.description}</p>
        )}

        <div className="-mx-4 mt-4 flex gap-1.5 overflow-x-auto px-4 [-ms-overflow-style:none] [scrollbar-width:none] lg:mx-0 lg:px-0 [&::-webkit-scrollbar]:hidden">
          {!readOnly && (
            <>
              <Link href={`/commu/groupes/${band.id}/raconter`} className={CHIP}>
                <Icon name="check" className="h-4 w-4" />
                {t("tellRehearsal")}
              </Link>
              <button onClick={() => setShowChat(true)} className={CHIP}>
                <Icon name="chat_bubble_outline" className="h-4 w-4" />
                {t("chat")}
              </button>
              <button onClick={() => setShowJam(true)} className={CHIP}>
                <Icon name="music_note" className="h-4 w-4" />
                {t("startJam")}
              </button>
              <button onClick={() => setShowCreateRehearsal(true)} className={CHIP}>
                <Icon name="event" className="h-4 w-4" />
                {t("planRehearsal")}
              </button>
              <button onClick={() => setShowCreatePoll(true)} className={CHIP}>
                <Icon name="calendar_month" className="h-4 w-4" />
                {tp("suggest")}
              </button>
            </>
          )}
          <Link href={`/setlists/tech-rider/${band.id}`} className={CHIP}>
            <Icon name="description" className="h-4 w-4" />
            {t("techRider")}
          </Link>
          {canInvite && (
            <button onClick={() => setShowInvite(true)} className={CHIP}>
              <Icon name="person_add" className="h-4 w-4" />
              {t("invite")}
            </button>
          )}
        </div>
      </div>

      {status !== "active" && (
        <div className="flex flex-wrap items-center gap-3 border-y border-border py-3">
          <p className="min-w-0 flex-1 basis-56 text-sm text-muted-foreground">
            {readOnly || !graceEndsAt
              ? t("readOnlyBanner", { name: ownerName })
              : t("graceBanner", {
                  name: ownerName,
                  date: new Date(graceEndsAt).toLocaleDateString(intlLocale, {
                    day: "numeric",
                    month: "long",
                  }),
                })}
          </p>
          {isOwner && (
            <Link
              href={pricingHref("band")}
              className="inline-flex min-h-[40px] shrink-0 items-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
            >
              {t("renewPlan")}
            </Link>
          )}
        </div>
      )}

      {!readOnly && band.public_page !== false && band.slug && (
        <BandPublicPageIntro bandId={band.id} slug={band.slug} canManage={isAdmin} />
      )}

      {activeJam && (
        <div className="flex items-center gap-3 border-y border-border py-3">
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-destructive" />
          <div className="min-w-0 flex-1">
            <p className="font-display text-xl font-extrabold uppercase leading-none">{t("jamRunning")}</p>
            <p className="truncate text-xs text-muted-foreground">{t("joinSession")}</p>
          </div>
          <Link
            href={`/jam/${activeJam.id}`}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90"
          >
            {t("join")}
            <Icon name="chevron_right" className="h-4 w-4" strokeWidth={2.25} />
          </Link>
        </div>
      )}

      <section>
        <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
          <h2 className={SECTION_TITLE}>
            {t("setlists")}{setlists.length > 0 && <span className="tabular"> · {setlists.length}</span>}
          </h2>
          {!readOnly && (
            <button
              onClick={() => setShowCreateSetlist(true)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-foreground hover:underline"
            >
              <Icon name="add" className="h-3.5 w-3.5" strokeWidth={2} />
              {t("setlist")}
            </button>
          )}
        </div>

        {setlists.length > 0 ? (
          <div>
            {setlists.map((setlist) => (
              <SetlistCard
                key={setlist.id}
                setlist={setlist}
                onClick={() => router.push(`/setlists/${setlist.id}`)}
              />
            ))}
          </div>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">{t("noSetlist")}</p>
        )}

        {myMembership && (
          <BandSetlistNotifications
            bandId={band.id}
            initialOn={myMembership.setlist_notifications ?? true}
          />
        )}
      </section>

      <BandConcertsSection bandId={band.id} concerts={concerts} readOnly={readOnly} />

      <BandCashSection bandId={band.id} cash={cash} currentUserId={currentUserId} />

      <BandRepertoireSection bandId={band.id} songs={repertoire} readOnly={readOnly} />

      <BandRecordingsSection bandId={band.id} recordings={recordings} readOnly={readOnly} />

      <RehearsalPollsSection
        polls={polls}
        members={band.members}
        currentUserId={currentUserId}
        isAdmin={isAdmin}
        readOnly={readOnly}
      />

      <section>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2">
          <h2 className={SECTION_TITLE}>
            {t("upcoming")}
            {upcomingRehearsals.length > 0 && <span className="tabular"> · {upcomingRehearsals.length}</span>}
          </h2>

          <div
            role="group"
            aria-label={t("viewAria")}
            className="grid grid-cols-2 gap-0.5 rounded-xl border border-border bg-card p-[3px]"
          >
            {(["list", "calendar"] as const).map((view) => (
              <button
                key={view}
                onClick={() => setRehearsalView(view)}
                aria-pressed={rehearsalView === view}
                className={`flex min-h-[32px] items-center justify-center gap-1.5 rounded-[9px] px-3 text-xs font-semibold transition-colors ${
                  rehearsalView === view
                    ? "bg-secondary text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Icon name={view === "list" ? "list" : "calendar_month"} className="h-3.5 w-3.5" />
                {view === "list" ? t("list") : t("calendar")}
              </button>
            ))}
          </div>
        </div>

        {myMembership && (
          <BandRehearsalNotifications
            bandId={band.id}
            initialOn={myMembership.rehearsal_notifications ?? true}
          />
        )}

        {rehearsalView === "calendar" ? (
          <div className="pt-3">
            <RehearsalCalendar
              rehearsals={rehearsals}
              onRehearsalClick={(rehearsal) => router.push(`/setlists/rehearsals/${rehearsal.id}`)}
            />
          </div>
        ) : upcomingRehearsals.length > 0 ? (
          <div>
            {upcomingRehearsals.map((rehearsal) => (
              <RehearsalCard
                key={rehearsal.id}
                rehearsal={rehearsal}
                currentUserId={currentUserId}
                onClick={() => router.push(`/setlists/rehearsals/${rehearsal.id}`)}
              />
            ))}
          </div>
        ) : (
          <p className="py-6 text-sm text-muted-foreground">{t("noRehearsal")}</p>
        )}
      </section>

      <BandRehearsalJournal
        bandId={band.id}
        journal={journal}
        currentUserId={currentUserId}
        readOnly={readOnly}
      />

      {band.slug && (
        <BandPublicPageCard
          bandId={band.id}
          slug={band.slug}
          visible={band.public_page !== false}
          canManage={isAdmin}
          readOnly={readOnly}
        />
      )}

      <section>
        <h2 className={`border-b border-border pb-2 ${SECTION_TITLE}`}>
          {t("members")} <span className="tabular">· {band.members.length}/{BAND_MAX_MEMBERS}</span>
        </h2>
        {/* Le line-up en une ligne : qui tient quoi, d'un coup d'oeil. */}
        {lineup.length > 0 && (
          <p className="border-b border-border py-2 text-xs text-muted-foreground">
            <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.08em]">{t("lineup")}</span>{" "}
            {lineup.map((poste) => (poste.members.length > 1 ? `${poste.label} ×${poste.members.length}` : poste.label)).join(" · ")}
          </p>
        )}
        <ul>
          {band.members.map((member) => (
            <li key={member.id} className="flex items-center gap-3 border-b border-border py-3">
              {member.profile?.avatar_url ? (
                <Image
                  src={member.profile.avatar_url}
                  alt=""
                  className="h-10 w-10 shrink-0 rounded-full object-cover"
                  width={40}
                  height={40}
                />
              ) : (
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary font-display text-base font-extrabold text-muted-foreground"
                >
                  {(member.profile?.display_name || member.profile?.username || "?")[0]?.toUpperCase()}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-lg font-extrabold uppercase leading-tight">
                  {member.profile?.display_name || member.profile?.username}
                </p>
                <BandMemberPoste
                  bandId={band.id}
                  member={member}
                  canEdit={!readOnly && (member.user_id === currentUserId || isAdmin)}
                />
              </div>
              {canOfferSeat &&
                member.user_id !== currentUserId &&
                member.profile?.plan !== "band" &&
                !seatInvitedIds.includes(member.user_id) && <OfferSeatButton memberId={member.user_id} />}
              {member.user_id === band.owner_id && (
                <span className="shrink-0 rounded border border-border px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-muted-foreground">
                  {t("admin")}
                </span>
              )}
            </li>
          ))}
        </ul>
        {isOwner && (
          <BandTransfer
            bandId={band.id}
            candidates={band.members.filter(
              (member) => member.user_id !== currentUserId && member.profile?.plan === "band"
            )}
          />
        )}
      </section>

      {showChat && (
        <ChatSheet title={band.name} closeLabel={t("closeChat")} onClose={() => setShowChat(false)}>
          <div className="min-h-0 flex-1">
            <BandChatPanel
              chat={chat}
              currentUserId={currentUserId}
              title={t("chat")}
              notifications={
                myMembership ? { bandId: band.id, initialOn: myMembership.chat_notifications ?? true } : undefined
              }
            />
          </div>
        </ChatSheet>
      )}

      <CreateSetlistModal
        isOpen={showCreateSetlist}
        onClose={() => setShowCreateSetlist(false)}
        onSuccess={handleRefresh}
        bands={[band]}
      />

      <InviteMemberModal
        isOpen={showInvite}
        onClose={() => setShowInvite(false)}
        onSuccess={handleRefresh}
        bandId={band.id}
        bandName={band.name}
      />

      <CreateRehearsalModal
        isOpen={showCreateRehearsal}
        onClose={() => setShowCreateRehearsal(false)}
        onSuccess={handleRefresh}
        band={band}
        setlists={setlists}
      />

      <CreateRehearsalPollModal
        isOpen={showCreatePoll}
        onClose={() => setShowCreatePoll(false)}
        onSuccess={handleRefresh}
        band={band}
        setlists={setlists}
      />

      <StartJamModal
        isOpen={showJam}
        onClose={() => setShowJam(false)}
        band={band}
      />
    </div>
  );
}
