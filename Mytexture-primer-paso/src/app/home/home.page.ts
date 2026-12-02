import { AfterViewInit, ChangeDetectorRef, Component, CUSTOM_ELEMENTS_SCHEMA, ElementRef, HostListener, OnDestroy, ViewChild, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService, AuthSelection, Gender, UserRole } from '../auth/auth.service';
import { DashboardDataService } from '../dashboard/dashboard-data.service';

@Component({ selector: 'app-home', templateUrl: './home.page.html', styleUrl: './home.page.scss', imports: [RouterLink], schemas: [CUSTOM_ELEMENTS_SCHEMA] })
export class HomePage implements AfterViewInit, OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly dashboardData = inject(DashboardDataService);
  private readonly router = inject(Router);
  private readonly changeDetector = inject(ChangeDetectorRef);
  @ViewChild('heroStage') private heroStage?: ElementRef<HTMLElement>;
  @ViewChild('skinTypesGrid') private skinTypesGrid?: ElementRef<HTMLElement>;
  private revealObserver?: IntersectionObserver;
  private lastScrollY = 0;
  private scrollDirection: 'down' | 'up' = 'down';
  onContentScroll(event: Event): void {
    const nextY = (event as CustomEvent<{ scrollTop: number }>).detail?.scrollTop ?? 0;
    if (nextY !== this.lastScrollY) this.scrollDirection = nextY > this.lastScrollY ? 'down' : 'up';
    this.lastScrollY = nextY;
  }
  readonly session = this.auth.getSession();
  hasActiveSession = !!this.session?.access_token && (!this.session.expires_at || this.session.expires_at * 1000 > Date.now());
  readonly metadata = this.session?.user?.user_metadata ?? {};
  readonly selection: AuthSelection = this.auth.getSelection(this.session?.user?.id) ?? {
    role: this.metadata['role'] === 'dermatologo' ? 'dermatologo' : 'usuario' as UserRole,
    gender: this.metadata['gender'] === 'hombre' ? 'hombre' : 'mujer' as Gender,
  };
  readonly email = this.session?.user?.email ?? '';
  readonly displayName = String(this.metadata['full_name'] ?? this.email.split('@')[0] ?? 'Mi perfil');
  readonly slides = [
    { image: '/assets/home-hair.jpg', position: 'center 42%', eyebrow: 'CABELLO', title: 'Tu textura, tu historia.', text: 'Conoce tu cabello y acompáñalo con cuidados que respetan su forma natural.' },
    { image: '/assets/home-skin.jpg', position: 'center 42%', eyebrow: 'PIEL', title: 'Cuida lo que te hace única.', text: 'Pequeños hábitos y orientación para una piel saludable, todos los días.' },
    { image: '/assets/home-cleanse.jpg', position: 'center 45%', eyebrow: 'RUTINAS', title: 'Un momento para ti.', text: 'Descubre rutinas sencillas que se adaptan a las necesidades de tu piel.' },
    { image: '/assets/home-curls.jpg', position: 'center 42%', eyebrow: 'TEXTURAS', title: 'Celebra cada rizo.', text: 'Aprende a cuidar, hidratar y disfrutar tu cabello con confianza.' },
    { image: '/assets/home-diversity.jpg', position: 'center 45%', eyebrow: 'BELLEZA REAL', title: 'Cada piel tiene su belleza.', text: 'MyTexture celebra la diversidad y te ayuda a encontrar lo que funciona para ti.' },
    { image: '/assets/home-portrait.jpg', position: 'center 34%', eyebrow: 'MYTEXTURE', title: 'Tu piel. Tu cabello. Tu historia.', text: 'Un espacio para conocerte y cuidar tu belleza con una mirada propia.' },
  ];
  activeSlide = 0; leavingSlide: number | null = null; copyVisible = true; menuOpen = false; deleteDialog = false; deleteConfirmed = false; deleteError = '';
  selectedSkin: number | null = null;
  readonly skinTypes = [
    { label: '01 · EQUILIBRADA', title: 'Piel normal', image: '/assets/skin-normal.png', description: 'Suele sentirse cómoda, con poros poco visibles y un brillo moderado. Su equilibrio natural puede cambiar con el clima, la edad o los productos que uses.', signs: 'Textura uniforme, poca tirantez y brillo controlado durante el día.', tips: ['Limpia suavemente por la mañana y por la noche.', 'Usa una hidratante ligera para mantener el confort.', 'Aplica protector solar de amplio espectro cada día.'] },
    { label: '02 · FALTA DE HIDRATACIÓN', title: 'Piel seca', image: '/assets/skin-dry.png', description: 'Puede sentirse tirante, áspera o descamarse cuando le falta hidratación o su barrera necesita más cuidado. Los limpiadores suaves y las cremas hidratantes ayudan a conservar la humedad.', signs: 'Sensación de tirantez, aspereza o pequeñas zonas descamadas.', tips: ['Elige un limpiador suave y evita el agua muy caliente.', 'Aplica crema hidratante después de lavar la piel.', 'Prefiere productos sin fragancia si notas sensibilidad.'] },
    { label: '03 · EXCESO DE SEBO', title: 'Piel grasa', image: '/assets/skin-oily.png', description: 'Produce más sebo y puede presentar brillo y poros más visibles. A veces aparecen puntos negros o brotes; frotar o resecar la piel puede irritarla.', signs: 'Brillo persistente, poros visibles y tendencia a puntos negros o brotes.', tips: ['Limpia con suavidad, sin frotar ni lavar en exceso.', 'Prueba hidratantes ligeras y productos no comedogénicos.', 'Mantén el protector solar aunque la piel sea brillante.'] },
    { label: '04 · ZONAS DIFERENTES', title: 'Piel mixta', image: '/assets/skin-combination.png', description: 'Combina zonas con más brillo, como la frente, la nariz y la barbilla, con otras normales o secas. Puede ayudar adaptar la hidratación según cada zona.', signs: 'Brillo en la zona T y sensación normal o seca en mejillas.', tips: ['Usa una limpieza suave para todo el rostro.', 'Aplica más hidratación en las zonas que se sienten secas.', 'Elige productos ligeros para la zona T.'] },
  ];
  promotion: { image: string; position: string; left: number; top: number; width: number; height: number; expanded: boolean; fading: boolean } | null = null;
  liftingSlideIndex: number | null = null;
  profilePhotoBusy = false;
  avatar = localStorage.getItem(`mytexture-profile-photo-${this.session?.user?.id ?? 'guest'}`) || this.defaultAvatar;
  private readonly carouselTimer = window.setInterval(() => this.nextSlide(), 4000);
  private transitionTimer = 0;
  get defaultAvatar(): string { return this.selection.role === 'dermatologo' ? '/assets/avatar-dermatologo.jpg' : this.selection.gender === 'hombre' ? '/assets/avatar-hombre.jpg' : '/assets/avatar-mujer.jpg'; }
  get slide() { return this.slides[this.activeSlide]; }
  get activeSkin() { return this.selectedSkin === null ? null : this.skinTypes[this.selectedSkin]; }
  openSkinDetails(index: number): void { this.selectedSkin = index; }
  closeSkinDetails(): void { this.selectedSkin = null; }
  @HostListener('document:keydown.escape') onEscapeKey(): void { this.closeSkinDetails(); }
  get previewSlides() {
    return [1, 2, 3].map((offset) => {
      const index = (this.activeSlide + offset) % this.slides.length;
      return { ...this.slides[index], index };
    });
  }
  goToSlide(index: number): void {
    if (index === this.activeSlide || this.promotion) return;
    window.clearTimeout(this.transitionTimer);
    const outgoingSlide = this.activeSlide;
    this.copyVisible = false;
    const stage = this.heroStage?.nativeElement;
    const thumbnail = stage?.querySelector<HTMLElement>(`[data-slide-index="${index}"]`);
    if (stage && thumbnail) {
      const stageRect = stage.getBoundingClientRect();
      const tileRect = thumbnail.getBoundingClientRect();
      this.liftingSlideIndex = index;
      this.promotion = {
        image: this.slides[index].image,
        position: this.slides[index].position,
        left: tileRect.left - stageRect.left,
        top: tileRect.top - stageRect.top,
        width: tileRect.width,
        height: tileRect.height,
        expanded: false,
        fading: false,
      };
      this.changeDetector.markForCheck();
      requestAnimationFrame(() => {
        if (this.promotion) {
          this.promotion = { ...this.promotion, expanded: true };
          this.changeDetector.markForCheck();
        }
      });
      this.transitionTimer = window.setTimeout(() => {
        this.leavingSlide = outgoingSlide;
        this.activeSlide = index;
        if (this.promotion) this.promotion = { ...this.promotion, fading: true };
        this.changeDetector.markForCheck();
        this.transitionTimer = window.setTimeout(() => {
          this.promotion = null;
          this.liftingSlideIndex = null;
          this.leavingSlide = null;
          this.copyVisible = true;
          this.changeDetector.markForCheck();
        }, 360);
      }, 760);
      return;
    }
    this.leavingSlide = outgoingSlide;
    this.activeSlide = index;
    this.changeDetector.markForCheck();
    this.transitionTimer = window.setTimeout(() => { this.leavingSlide = null; this.copyVisible = true; this.changeDetector.markForCheck(); }, 900);
  }
  nextSlide(): void { this.goToSlide((this.activeSlide + 1) % this.slides.length); }
  previousSlide(): void { this.goToSlide((this.activeSlide + this.slides.length - 1) % this.slides.length); }
  ngAfterViewInit(): void {
    void this.loadProfilePhoto();
    const cards = this.skinTypesGrid?.nativeElement.querySelectorAll<HTMLElement>('.skin-type-card');
    if (!cards?.length || !('IntersectionObserver' in window)) return;
    cards.forEach((card) => card.classList.add('skin-reveal', 'from-bottom'));
    this.revealObserver = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const card = entry.target as HTMLElement;
        if (entry.isIntersecting) {
          card.classList.remove('from-top', 'from-bottom');
          card.classList.add(this.scrollDirection === 'down' ? 'from-bottom' : 'from-top');
          requestAnimationFrame(() => card.classList.add('is-visible'));
        } else if (card.classList.contains('is-visible')) {
          card.classList.remove('is-visible');
          card.classList.remove('from-top', 'from-bottom');
          card.classList.add(this.scrollDirection === 'down' ? 'from-top' : 'from-bottom');
        }
      }
    }, { threshold: 0.18 });
    cards.forEach((card) => this.revealObserver?.observe(card));
  }
  toggleMenu(): void { this.menuOpen = !this.menuOpen; }
  private async loadProfilePhoto(): Promise<void> {
    if (!this.hasActiveSession) return;
    try {
      const photo = await this.dashboardData.loadProfilePhoto();
      if (photo) { this.avatar = photo; localStorage.setItem(`mytexture-profile-photo-${this.session?.user?.id ?? 'guest'}`, photo); }
    } catch (error) {
      this.deleteError = error instanceof Error ? error.message : 'No se pudo cargar tu foto guardada.';
    }
  }
  async onPhotoSelected(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return;
    if (!file.type.startsWith('image/') || file.size > 2 * 1024 * 1024) { this.deleteError = 'Elige una imagen de hasta 2 MB.'; return; }
    this.profilePhotoBusy = true; this.deleteError = '';
    try { this.avatar = await this.dashboardData.saveProfilePhoto(file); localStorage.setItem(`mytexture-profile-photo-${this.session?.user?.id ?? 'guest'}`, this.avatar); }
    catch (error) { this.deleteError = error instanceof Error ? error.message : 'No se pudo guardar tu foto.'; }
    finally { this.profilePhotoBusy = false; }
  }
  signOut(): void { this.auth.logout(); this.hasActiveSession = false; this.menuOpen = false; void this.router.navigateByUrl('/home'); }
  async confirmDelete(): Promise<void> { this.deleteConfirmed = true; this.deleteError = ''; try { await this.auth.deleteAccount(); await this.router.navigateByUrl('/choose'); } catch (error) { this.deleteError = error instanceof Error ? error.message : 'No se pudo eliminar la cuenta.'; this.deleteConfirmed = false; } }
  ngOnDestroy(): void {
    window.clearInterval(this.carouselTimer);
    window.clearTimeout(this.transitionTimer);
    this.revealObserver?.disconnect();
  }
}
