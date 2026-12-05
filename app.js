// Complete browser JavaScript
(function () {
  'use strict';

  /* ---------- Utility Helpers ---------- */
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const debounce = (fn, wait) => {
    let timeout;
    return (...args) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => fn.apply(this, args), wait);
    };
  };

  /* ---------- Three.js Scene Setup ---------- */
  let scene, camera, renderer, controls, windParticles, turbineGroup;
  const initThree = () => {
    if (typeof THREE === 'undefined') return;
    const canvas = $('#scene');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111114);
    scene.fog = new THREE.FogExp2(0x111114, 0.001);

    camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 2000);
    camera.position.set(0, 5, 15);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    canvas.appendChild(renderer.domElement);

    /* Lights */
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.2);
    keyLight.position.set(5, 10, 5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x00f0ff, 0.6);
    rimLight.position.set(-5, 5, -5);
    scene.add(rimLight);

    const hemiLight = new THREE.HemisphereLight(0x444444, 0x222222, 0.5);
    scene.add(hemiLight);

    const pointLight = new THREE.PointLight(0xff2244, 0.8, 200);
    pointLight.position.set(0, 10, 0);
    scene.add(pointLight);

    /* Ground */
    const groundGeo = new THREE.PlaneGeometry(200, 200);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x111114,
      roughness: 1,
      metalness: 0,
      normalMap: createGrainTexture(),
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    /* Chassis */
    const chassis = createChassis();
    scene.add(chassis);

    /* Wind Tunnel Particles */
    windParticles = createWindParticles();
    scene.add(windParticles);

    /* Turbine */
    turbineGroup = createTurbine();
    scene.add(turbineGroup);

    /* Resize */
    window.addEventListener('resize', onResize);
    onResize();
  };

  const onResize = () => {
    if (!camera || !renderer) return;
    const canvas = $('#scene');
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
  };

  /* ---------- Procedural Textures ---------- */
  const createGrainTexture = () => {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(size, size);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.random() * 255;
      data[i] = data[i + 1] = data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imageData, 0, 0);
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  };

  /* ---------- 3D Objects ---------- */
  const createChassis = () => {
    const geometry = new THREE.BoxGeometry(4, 1, 8, 32, 8, 64);
    const material = new THREE.MeshStandardMaterial({
      color: 0x111114,
      metalness: 0.8,
      roughness: 0.2,
      normalMap: createGrainTexture(),
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  };

  const createWindParticles = () => {
    const count = 2000;
    const geometry = new THREE.BufferGeometry();
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * 20;
      const y = Math.random() * 10 + 5;
      const z = (Math.random() - 0.5) * 20;
      positions.set([x, y, z], i * 3);
      colors.set([0, 0.7, 1], i * 3);
      sizes[i] = 0.5 + Math.random() * 1.5;
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
    geometry.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

    const material = new THREE.ShaderMaterial({
      uniforms: {
        color: { value: new THREE.Color(0x00f0ff) },
        pointTexture: { value: new THREE.TextureLoader().load('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8Xw8AAoMBgZ+Z4wAAAABJRU5ErkJggg==') },
      },
      vertexShader: `
        attribute float size;
        attribute vec3 customColor;
        varying vec3 vColor;
        void main() {
          vColor = customColor;
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * (300.0 / -mvPosition.z);
          gl_Position = projectionMatrix * mvPosition;
        }
      `,
      fragmentShader: `
        uniform vec3 color;
        uniform sampler2D pointTexture;
        varying vec3 vColor;
        void main() {
          gl_FragColor = vec4(color * vColor, 1.0);
          gl_FragColor = gl_FragColor * texture2D(pointTexture, gl_PointCoord);
        }
      `,
      blending: THREE.AdditiveBlending,
      depthTest: false,
      transparent: true,
    });

    const points = new THREE.Points(geometry, material);
    return points;
  };

  const createTurbine = () => {
    const group = new THREE.Group();
    const bladeGeo = new THREE.CylinderGeometry(0.05, 0.05, 4, 32);
    const bladeMat = new THREE.MeshStandardMaterial({
      color: 0x111114,
      metalness: 0.9,
      roughness: 0.1,
      normalMap: createGrainTexture(),
    });
    for (let i = 0; i < 3; i++) {
      const blade = new THREE.Mesh(bladeGeo, bladeMat);
      blade.rotation.z = Math.PI / 2;
      blade.position.x = Math.cos((i / 3) * Math.PI * 2) * 1.5;
      blade.position.y = Math.sin((i / 3) * Math.PI * 2) * 1.5;
      group.add(blade);
    }
    group.position.set(0, 2, 0);
    group.rotation.x = Math.PI / 2;
    return group;
  };

  /* ---------- Animation Loop ---------- */
  const animate = () => {
    requestAnimationFrame(animate);
    const time = performance.now() * 0.001;
    if (turbineGroup) turbineGroup.rotation.y = time * 2;
    if (windParticles) windParticles.rotation.y = time * 0.5;
    renderer.render(scene, camera);
  };

  /* ---------- Camera Parallax & Scroll Interaction ---------- */
  const onMouseMove = (e) => {
    const rect = $('#hero').getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    camera.position.x = x * 2;
    camera.position.y = y * 2 + 5;
    camera.lookAt(0, 0, 0);
  };

  const onScroll = debounce(() => {
    const heroHeight = $('#hero').offsetHeight;
    const scrollY = window.scrollY;
    const progress = Math.min(scrollY / heroHeight, 1);
    camera.position.z = 15 - progress * 5;
    camera.rotation.x = progress * 0.2;
  }, 10);

  /* ---------- Mode Switcher ---------- */
  const modeData = {
    downforce: {
      color: 0x00f0ff,
      intensity: 1.2,
      windSpeed: 1.0,
    },
    drag: {
      color: 0x00f0ff,
      intensity: 0.8,
      windSpeed: 0.5,
    },
    thermal: {
      color: 0xff2244,
      intensity: 0.6,
      windSpeed: 0.3,
    },
  };

  const setMode = (mode) => {
    const data = modeData[mode];
    if (!data) return;
    // Update lights
    scene.children.forEach((c) => {
      if (c.isDirectionalLight) c.intensity = data.intensity;
      if (c.isPointLight) c.intensity = data.intensity * 0.8;
    });
    // Update wind particles speed
    if (windParticles) {
      windParticles.rotation.y = performance.now() * 0.001 * data.windSpeed;
    }
    // Update UI
    $$(`.mode-btn`).forEach((btn) => btn.classList.remove('active'));
    $(`.mode-btn[data-mode="${mode}"]`).classList.add('active');
  };

  /* ---------- Spec Card Modal ---------- */
  const openModal = (title, content) => {
    $('#modal-title').textContent = title;
    $('#modal-body').innerHTML = content;
    $('#modal').classList.remove('hidden');
  };

  const closeModal = () => {
    $('#modal').classList.add('hidden');
  };

  /* ---------- Calculator ---------- */
  const calc = () => {
    const speed = parseFloat($('#speed-slider').value);
    const wing = parseFloat($('#wing-slider').value);
    const downforce = Math.round(1847 + (wing * 50));
    const drag = Math.round(412 + (speed * 0.5));
    const lap = (speed / 100).toFixed(1);
    $('#downforce-out').textContent = downforce;
    $('#drag-out').textContent = drag;
    $('#lap-out').textContent = `1:${lap}`;
  };

  /* ---------- Booking Form ---------- */
  const validateForm = () => {
    const name = $('#f-name');
    const email = $('#f-email');
    const track = $('#f-track');
    const date = $('#f-date');
    let valid = true;
    const msg = $('#form-msg');
    msg.textContent = '';
    if (!name.value.trim()) { valid = false; name.classList.add('invalid'); } else name.classList.remove('invalid');
    if (!email.value.match(/^[^@]+@[^@]+\.[^@]+$/)) { valid = false; email.classList.add('invalid'); } else email.classList.remove('invalid');
    if (!track.value) { valid = false; track.classList.add('invalid'); } else track.classList.remove('invalid');
    if (!date.value) { valid = false; date.classList.add('invalid'); } else date.classList.remove('invalid');
    if (!valid) msg.textContent = 'Please correct highlighted fields.';
    return valid;
  };

  const submitForm = (e) => {
    e.preventDefault();
    if (!validateForm()) return;
    const data = {
      name: $('#f-name').value,
      email: $('#f-email').value,
      track: $('#f-track').value,
      date: $('#f-date').value,
      brief: $('#f-brief').value,
    };
    // Simulate API call
    setTimeout(() => {
      $('#form-msg').textContent = 'Request submitted! We will contact you shortly.';
      $('#booking-form').reset();
    }, 500);
  };

  /* ---------- Audio Feedback ---------- */
  const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  const playHover = () => {
    const osc = audioCtx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(200, audioCtx.currentTime);
    osc.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
  };

  const playClick = () => {
    const osc = audioCtx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(400, audioCtx.currentTime);
    osc.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.1);
  };

  /* ---------- Event Bindings ---------- */
  const bindEvents = () => {
    /* Three.js */
    $('#hero').addEventListener('mousemove', onMouseMove);
    window.addEventListener('scroll', onScroll);

    /* Mode Buttons */
    $$(`.mode-btn`).forEach((btn) => {
      btn.addEventListener('click', () => {
        playClick();
        setMode(btn.dataset.mode);
      });
    });

    /* Spec Cards */
    $$(`.spec-card`).forEach((card) => {
      card.addEventListener('click', () => {
        playHover();
        const modalId = card.dataset.modal;
        const modalContent = `<p>Detailed data for ${modalId} will appear here.</p>`;
        openModal(card.querySelector('h3').textContent, modalContent);
      });
    });

    /* Modal Close */
    $('#modal-close').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', (e) => {
      if (e.target === $('#modal')) closeModal();
    });

    /* Calculator */
    $('#speed-slider').addEventListener('input', calc);
    $('#wing-slider').addEventListener('input', calc);
    calc();

    /* Booking Form */
    $('#booking-form').addEventListener('submit', submitForm);

    /* Audio on first interaction */
    const initAudio = () => {
      audioCtx.resume();
      document.removeEventListener('click', initAudio);
    };
    document.addEventListener('click', initAudio);
  };

  /* ---------- Init ---------- */
  const init = () => {
    initThree();
    bindEvents();
    animate();
  };

  /* ---------- Start ---------- */
  document.addEventListener('DOMContentLoaded', init);
})();