// ============================================================
// BLUEBERRY MATH + SESI - BACKEND INTEGRATION
// ============================================================
// Versão: 1.0
// Data: 03 de Fevereiro de 2026
// ============================================================

// ============================================================
// 1. CONFIGURAÇÃO FIREBASE
// ============================================================

// Inicializar Firebase (CDN version - para HTML estático)
const firebaseConfig = {
  apiKey: "AIzaSyAjJXpPaqIZkZlPF-NQ8h4f3kVjCAzzWeA",
  authDomain: "blueberry-trainer.firebaseapp.com",
  projectId: "blueberry-trainer",
  storageBucket: "blueberry-trainer.firebasestorage.app",
  messagingSenderId: "563772919034",
  appId: "1:563772919034:web:253cdcb737c5b1a307cd43",
  measurementId: "G-C4J2WWYPFV"
};

// Inicializar Firebase App
if (!firebase.apps || firebase.apps.length === 0) {
  firebase.initializeApp(firebaseConfig);
  console.log('🔥 Firebase inicializado');
}

// Obter instâncias
const auth = firebase.auth();
const db = firebase.firestore();

// ============================================================
// 2. FUNÇÕES DE AUTENTICAÇÃO
// ============================================================

/**
 * Faz login do usuário (professor ou admin)
 * @param {string} email - Email do usuário
 * @param {string} password - Senha do usuário
 * @returns {Promise<Object>} Dados do usuário logado
 */
async function login(email, password) {
  try {
    // Fazer login com Firebase Authentication
    const userCredential = await auth.signInWithEmailAndPassword(email, password);
    const user = userCredential.user;
    
    // Buscar dados adicionais do usuário no Firestore
    const userDoc = await db.collection('users').doc(user.uid).get();
    
    if (!userDoc.exists) {
      throw new Error('Usuário não encontrado no banco de dados. Contate o administrador.');
    }
    
    const userData = userDoc.data();
    
    // Salvar dados do usuário no localStorage
    const currentUser = {
      uid: user.uid,
      email: user.email,
      name: userData.name,
      role: userData.role, // 'professor', 'ponto-focal', 'admin'
      schoolId: userData.schoolId,
      schoolName: userData.schoolName,
      completedLevels: userData.completedLevels || { bronze: false, prata: false, ouro: false },
      progress: userData.progress || {},
      createdAt: userData.createdAt?.toDate().toISOString() || new Date().toISOString()
    };
    
    localStorage.setItem('currentUser', JSON.stringify(currentUser));
    
    console.log('✅ Login realizado com sucesso:', currentUser);
    return currentUser;
    
  } catch (error) {
    console.error('❌ Erro no login:', error);
    
    let errorMessage = 'Erro ao fazer login. Verifique suas credenciais.';
    
    if (error.code === 'auth/invalid-email') {
      errorMessage = 'Email inválido.';
    } else if (error.code === 'auth/wrong-password') {
      errorMessage = 'Senha incorreta.';
    } else if (error.code === 'auth/user-not-found') {
      errorMessage = 'Usuário não encontrado.';
    } else if (error.code === 'auth/too-many-requests') {
      errorMessage = 'Muitas tentativas. Tente novamente mais tarde.';
    }
    
    throw new Error(errorMessage);
  }
}

/**
 * Faz logout do usuário
 */
async function logout() {
  try {
    await auth.signOut();
    localStorage.removeItem('currentUser');
    console.log('✅ Logout realizado com sucesso');
  } catch (error) {
    console.error('❌ Erro ao fazer logout:', error);
    throw error;
  }
}

/**
 * Verifica se usuário está logado
 * @returns {Object|null} Dados do usuário ou null
 */
function getCurrentUser() {
  const userStr = localStorage.getItem('currentUser');
  return userStr ? JSON.parse(userStr) : null;
}

/**
 * Verifica se usuário é admin
 * @returns {boolean}
 */
function isAdmin() {
  const user = getCurrentUser();
  return user && user.role === 'admin';
}

/**
 * Verifica se usuário é ponto focal
 * @returns {boolean}
 */
function isPontoFocal() {
  const user = getCurrentUser();
  return user && (user.role === 'ponto-focal' || user.role === 'admin');
}

/**
 * Protege rotas - redireciona se não estiver logado
 * @param {string} redirectUrl - URL para redirecionar se não logado
 */
function requireAuth(redirectUrl = 'login.html') {
  const user = getCurrentUser();
  if (!user) {
    window.location.href = redirectUrl;
  }
}

/**
 * Protege rotas por nível - redireciona se não concluiu nível anterior
 * @param {string} level - 'bronze', 'prata', 'ouro'
 * @param {string} redirectUrl - URL para redirecionar se não autorizado
 */
function requireLevel(level, redirectUrl = 'dashboard.html') {
  const user = getCurrentUser();
  
  if (!user) {
    window.location.href = 'login.html';
    return;
  }
  
  // Bronze: sempre acessível para usuários logados
  if (level === 'bronze') {
    return;
  }
  
  // Prata: requer Bronze concluído
  if (level === 'prata' && !user.completedLevels?.bronze) {
    alert('Você precisa concluir a Certificação Bronze primeiro.');
    window.location.href = redirectUrl;
    return;
  }
  
  // Ouro: requer Prata concluída
  if (level === 'ouro' && !user.completedLevels?.prata) {
    alert('Você precisa concluir a Certificação Prata primeiro.');
    window.location.href = redirectUrl;
    return;
  }
}

// ============================================================
// 3. FUNÇÕES DE GERENCIAMENTO DE USUÁRIOS (ADMIN ONLY)
// ============================================================

/**
 * Cria novo usuário (admin only)
 * @param {Object} userData - Dados do usuário
 * @param {string} userData.email - Email do usuário
 * @param {string} userData.password - Senha do usuário
 * @param {string} userData.name - Nome completo
 * @param {string} userData.role - 'professor', 'ponto-focal', 'admin'
 * @param {string} userData.schoolId - ID da escola
 * @param {string} userData.schoolName - Nome da escola
 * @returns {Promise<string>} UID do usuário criado
 */
async function createUser(userData) {
  try {
    // Verificar se é admin
    if (!isAdmin()) {
      throw new Error('Apenas administradores podem criar usuários.');
    }
    
    // Criar usuário no Firebase Authentication
    const userCredential = await auth.createUserWithEmailAndPassword(
      userData.email,
      userData.password
    );
    
    const uid = userCredential.user.uid;
    
    // Salvar dados adicionais no Firestore
    const userDoc = {
      uid: uid,
      email: userData.email,
      name: userData.name,
      role: userData.role || 'professor',
      schoolId: userData.schoolId,
      schoolName: userData.schoolName,
      completedLevels: {
        bronze: false,
        prata: false,
        ouro: false
      },
      progress: {},
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdBy: getCurrentUser().uid
    };
    
    await db.collection('users').doc(uid).set(userDoc);
    
    console.log('✅ Usuário criado com sucesso:', uid);
    return uid;
    
  } catch (error) {
    console.error('❌ Erro ao criar usuário:', error);
    
    let errorMessage = 'Erro ao criar usuário.';
    
    if (error.code === 'auth/email-already-in-use') {
      errorMessage = 'Email já está em uso.';
    } else if (error.code === 'auth/invalid-email') {
      errorMessage = 'Email inválido.';
    } else if (error.code === 'auth/weak-password') {
      errorMessage = 'Senha fraca. Use pelo menos 6 caracteres.';
    }
    
    throw new Error(errorMessage);
  }
}

/**
 * Lista todos os usuários (admin only)
 * @returns {Promise<Array>} Lista de usuários
 */
async function listAllUsers() {
  try {
    const snapshot = await db.collection('users').orderBy('createdAt', 'desc').get();
    
    const users = [];
    snapshot.forEach(doc => {
      users.push({
        uid: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate().toISOString() || null
      });
    });
    
    return users;
  } catch (error) {
    console.error('❌ Erro ao listar usuários:', error);
    throw error;
  }
}

/**
 * Lista usuários por escola
 * @param {string} schoolId - ID da escola
 * @returns {Promise<Array>} Lista de usuários da escola
 */
async function listUsersBySchool(schoolId) {
  try {
    const snapshot = await db
      .collection('users')
      .where('schoolId', '==', schoolId)
      .orderBy('name', 'asc')
      .get();
    
    const users = [];
    snapshot.forEach(doc => {
      users.push({
        uid: doc.id,
        ...doc.data(),
        createdAt: doc.data().createdAt?.toDate().toISOString() || null
      });
    });
    
    return users;
  } catch (error) {
    console.error('❌ Erro ao listar usuários por escola:', error);
    throw error;
  }
}

/**
 * Atualiza dados de usuário
 * @param {string} uid - UID do usuário
 * @param {Object} updates - Campos a atualizar
 */
async function updateUser(uid, updates) {
  try {
    await db.collection('users').doc(uid).update({
      ...updates,
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    
    console.log('✅ Usuário atualizado:', uid);
  } catch (error) {
    console.error('❌ Erro ao atualizar usuário:', error);
    throw error;
  }
}

/**
 * Deleta usuário (admin only)
 * @param {string} uid - UID do usuário
 */
async function deleteUser(uid) {
  try {
    // Deletar do Firestore
    await db.collection('users').doc(uid).delete();
    
    console.log('✅ Usuário deletado:', uid);
  } catch (error) {
    console.error('❌ Erro ao deletar usuário:', error);
    throw error;
  }
}

// ============================================================
// 4. FUNÇÕES DE PROGRESSO E CERTIFICAÇÃO
// ============================================================

/**
 * Marca módulo como assistido
 * @param {string} moduleId - ID do módulo (ex: 'modulo-1')
 * @param {string} level - Nível ('bronze', 'prata', 'ouro')
 */
async function markModuleAsWatched(moduleId, level) {
  try {
    const user = getCurrentUser();
    if (!user) {
      throw new Error('Usuário não logado.');
    }
    
    // Atualizar no Firestore
    const modulePath = `progress.${level}.${moduleId}`;
    await db.collection('users').doc(user.uid).update({
      [modulePath]: {
        watched: true,
        watchedAt: firebase.firestore.FieldValue.serverTimestamp()
      },
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    
    // Atualizar localStorage
    if (!user.progress) user.progress = {};
    if (!user.progress[level]) user.progress[level] = {};
    user.progress[level][moduleId] = {
      watched: true,
      watchedAt: new Date().toISOString()
    };
    
    localStorage.setItem('currentUser', JSON.stringify(user));
    
    console.log('✅ Módulo marcado como assistido:', moduleId);
    
  } catch (error) {
    console.error('❌ Erro ao marcar módulo:', error);
    throw error;
  }
}

/**
 * Marca nível como concluído
 * @param {string} level - Nível ('bronze', 'prata', 'ouro')
 */
async function completeLevel(level) {
  try {
    const user = getCurrentUser();
    if (!user) {
      throw new Error('Usuário não logado.');
    }
    
    // Atualizar no Firestore
    const levelPath = `completedLevels.${level}`;
    await db.collection('users').doc(user.uid).update({
      [levelPath]: true,
      [`${level}CompletedAt`]: firebase.firestore.FieldValue.serverTimestamp(),
      updatedAt: firebase.firestore.FieldValue.serverTimestamp()
    });
    
    // Atualizar localStorage
    if (!user.completedLevels) {
      user.completedLevels = { bronze: false, prata: false, ouro: false };
    }
    user.completedLevels[level] = true;
    
    localStorage.setItem('currentUser', JSON.stringify(user));
    
    console.log('✅ Nível concluído:', level);
    
    // Atualizar localStorage antigo (compatibilidade)
    const oldFormat = JSON.parse(localStorage.getItem('blueberry-completed-levels') || '{}');
    oldFormat[level] = true;
    localStorage.setItem('blueberry-completed-levels', JSON.stringify(oldFormat));
    
  } catch (error) {
    console.error('❌ Erro ao completar nível:', error);
    throw error;
  }
}

/**
 * Obtém progresso do usuário
 * @returns {Object} Progresso do usuário
 */
function getUserProgress() {
  const user = getCurrentUser();
  return user?.progress || {};
}

/**
 * Obtém níveis concluídos do usuário
 * @returns {Object} Níveis concluídos
 */
function getCompletedLevels() {
  const user = getCurrentUser();
  return user?.completedLevels || { bronze: false, prata: false, ouro: false };
}

// ============================================================
// 5. FUNÇÕES DE ESCOLAS
// ============================================================

/**
 * Cria nova escola (admin only)
 * @param {Object} schoolData - Dados da escola
 * @param {string} schoolData.name - Nome da escola
 * @param {string} schoolData.code - Código da escola (ex: SP001)
 * @returns {Promise<string>} ID da escola criada
 */
async function createSchool(schoolData) {
  try {
    if (!isAdmin()) {
      throw new Error('Apenas administradores podem criar escolas.');
    }
    
    const schoolDoc = {
      name: schoolData.name,
      code: schoolData.code,
      teachersCount: 0,
      completedBronze: 0,
      completedPrata: 0,
      completedOuro: 0,
      createdAt: firebase.firestore.FieldValue.serverTimestamp(),
      createdBy: getCurrentUser().uid
    };
    
    const docRef = await db.collection('schools').add(schoolDoc);
    
    console.log('✅ Escola criada com sucesso:', docRef.id);
    return docRef.id;
    
  } catch (error) {
    console.error('❌ Erro ao criar escola:', error);
    throw error;
  }
}

/**
 * Lista todas as escolas
 * @returns {Promise<Array>} Lista de escolas
 */
async function listSchools() {
  try {
    const snapshot = await db
      .collection('schools')
      .orderBy('name', 'asc')
      .get();
    
    const schools = [];
    snapshot.forEach(doc => {
      schools.push({
        id: doc.id,
        ...doc.data()
      });
    });
    
    return schools;
  } catch (error) {
    console.error('❌ Erro ao listar escolas:', error);
    throw error;
  }
}

/**
 * Obtém estatísticas de uma escola
 * @param {string} schoolId - ID da escola
 * @returns {Promise<Object>} Estatísticas da escola
 */
async function getSchoolStats(schoolId) {
  try {
    // Buscar dados da escola
    const schoolDoc = await db.collection('schools').doc(schoolId).get();
    
    if (!schoolDoc.exists) {
      throw new Error('Escola não encontrada.');
    }
    
    const schoolData = schoolDoc.data();
    
    // Buscar professores da escola
    const teachers = await listUsersBySchool(schoolId);
    
    // Calcular estatísticas
    const completedBronze = teachers.filter(t => t.completedLevels?.bronze).length;
    const completedPrata = teachers.filter(t => t.completedLevels?.prata).length;
    const completedOuro = teachers.filter(t => t.completedLevels?.ouro).length;
    
    return {
      schoolName: schoolData.name,
      totalTeachers: teachers.length,
      completedBronze: completedBronze,
      completedPrata: completedPrata,
      completedOuro: completedOuro,
      teachers: teachers
    };
    
  } catch (error) {
    console.error('❌ Erro ao obter estatísticas da escola:', error);
    throw error;
  }
}

// ============================================================
// 6. FUNÇÕES DE SUPORTE E UTILIDADES
// ============================================================

/**
 * Mostra alerta na tela
 * @param {string} message - Mensagem
 * @param {string} type - 'success', 'error', 'warning', 'info'
 * @param {number} duration - Duração em ms (default: 5000)
 */
function showAlert(message, type = 'info', duration = 5000) {
  // Criar elemento de alerta
  const alertDiv = document.createElement('div');
  alertDiv.className = `blueberry-alert blueberry-alert-${type}`;
  alertDiv.style.cssText = `
    position: fixed;
    top: 20px;
    right: 20px;
    z-index: 9999;
    min-width: 300px;
    max-width: 500px;
    padding: 16px 20px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    background: ${getAlertColor(type)};
    color: white;
    font-weight: 500;
    display: flex;
    align-items: center;
    gap: 12px;
    font-family: 'Inter', sans-serif;
    animation: slideInRight 0.3s ease-out;
  `;
  
  const icon = getAlertIcon(type);
  alertDiv.innerHTML = `
    <span style="font-size: 20px;">${icon}</span>
    <span style="flex: 1;">${message}</span>
    <button type="button" style="margin-left: auto; background: none; border: none; color: white; font-size: 22px; cursor: pointer; padding: 0; line-height: 1;" onclick="this.parentElement.remove()">
      ×
    </button>
  `;
  
  document.body.appendChild(alertDiv);
  
  // Remover após duration
  setTimeout(() => {
    alertDiv.style.animation = 'slideOutRight 0.3s ease-out';
    setTimeout(() => {
      if (alertDiv.parentNode) {
        alertDiv.parentNode.removeChild(alertDiv);
      }
    }, 300);
  }, duration);
}

function getAlertColor(type) {
  const colors = {
    success: '#00875A',
    error: '#DE350B',
    warning: '#FF991F',
    info: '#0065FF'
  };
  return colors[type] || colors.info;
}

function getAlertIcon(type) {
  const icons = {
    success: '✅',
    error: '❌',
    warning: '⚠️',
    info: 'ℹ️'
  };
  return icons[type] || icons.info;
}

/**
 * Capitaliza primeira letra
 * @param {string} str - String
 * @returns {string}
 */
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Formata data
 * @param {string|Date} date - Data
 * @returns {string}
 */
function formatDate(date) {
  if (!date) return '';
  const d = new Date(date);
  return d.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// ============================================================
// 7. EXPORTAÇÃO GLOBAL
// ============================================================

// Exportar funções globais (para uso no HTML inline)
window.blueberry = {
  // Instâncias Firebase
  auth,
  db,
  
  // Autenticação
  login,
  logout,
  getCurrentUser,
  isAdmin,
  isPontoFocal,
  requireAuth,
  requireLevel,
  
  // Usuários
  createUser,
  listAllUsers,
  listUsersBySchool,
  updateUser,
  deleteUser,
  
  // Progresso
  markModuleAsWatched,
  completeLevel,
  getUserProgress,
  getCompletedLevels,
  
  // Escolas
  createSchool,
  listSchools,
  getSchoolStats,
  
  // Utilidades
  showAlert,
  capitalize,
  formatDate
};

// Adicionar estilos para animações
const style = document.createElement('style');
style.textContent = `
  @keyframes slideInRight {
    from {
      transform: translateX(100%);
      opacity: 0;
    }
    to {
      transform: translateX(0);
      opacity: 1;
    }
  }
  
  @keyframes slideOutRight {
    from {
      transform: translateX(0);
      opacity: 1;
    }
    to {
      transform: translateX(100%);
      opacity: 0;
    }
  }
`;
document.head.appendChild(style);

console.log('✅ Blueberry Backend carregado com sucesso!');
console.log('📚 Use window.blueberry ou window.BlueberryBackend para acessar as funções.');

// Alias para compatibilidade
window.BlueberryBackend = window.blueberry;
