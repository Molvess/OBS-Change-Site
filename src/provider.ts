import { snapshotSchema, type AcademicProvider, type Snapshot } from './domain'

const demo: Snapshot = {
  student: { name: 'Deniz Yılmaz', initials: 'DY', studentNo: 'DEMO-2026-041', program: 'Bilgisayar Programcılığı', school: 'Boğazlıyan Meslek Yüksekokulu', level: 'Ön lisans', status: 'Aktif', admission: '2025 Güz' },
  periods: [{ id: '2026-guz', label: '2026–2027 Güz', short: 'Güz 2026' }, { id: '2025-bahar', label: '2025–2026 Bahar', short: 'Bahar 2026' }, { id: '2025-guz', label: '2025–2026 Güz', short: 'Güz 2025' }],
  activePeriodId: '2026-guz',
  courses: [
    { id:'bpr231', code:'BPR231', name:'Sistem Analizi ve Tasarımı', instructor:'Öğr. Gör. Ferhat Özeler', credits:3, ects:5, color:'blue' },
    { id:'bpr722', code:'BPR722', name:'Dönem Projesi', instructor:'Öğr. Gör. Ece Elmacı', credits:3, ects:5, color:'violet' },
    { id:'bpr701', code:'BPR701', name:'İleri İnternet Programlama', instructor:'Dr. Öğr. Üyesi Ömer Dağıstanlı', credits:3, ects:5, color:'orange' },
    { id:'bpr710', code:'BPR710', name:'Oyun Tasarımı ve Programlama', instructor:'Öğr. Gör. Ferhat Özeler', credits:3, ects:5, color:'teal' },
    { id:'bpr232', code:'BPR232', name:'Yapay Zekâya Giriş', instructor:'Öğr. Gör. Anıl Kuş', credits:3, ects:4, color:'rose' },
    { id:'ing001', code:'ING001', name:'İngilizce I', instructor:'Öğr. Gör. Serhat Bolat', credits:2, ects:2, color:'slate' },
    { id:'tdl001', code:'TDL001', name:'Türk Dili I', instructor:'Öğr. Gör. Mehmet Ali Kiraz', credits:2, ects:2, color:'amber' },
    { id:'ait001', code:'AIT001', name:'Atatürk İlkeleri ve İnkılap Tarihi I', instructor:'Öğr. Gör. Meral Şahin', credits:2, ects:2, color:'indigo' },
    { id:'bpr112', code:'BPR112', name:'İşletim Sistemleri', instructor:'Öğr. Gör. Ayşe Demir', credits:3, ects:4, color:'blue' },
    { id:'bpr113', code:'BPR113', name:'Yazılım Mimarileri', instructor:'Öğr. Gör. Murat Kaya', credits:2, ects:2, color:'violet' },
    { id:'mat001', code:'MAT001', name:'Matematik', instructor:'Öğr. Gör. Selin Ak', credits:3, ects:4, color:'orange' },
    { id:'wtt001', code:'WTT001', name:'Web Tasarım Temelleri', instructor:'Öğr. Gör. Banu Can', credits:3, ects:4, color:'teal' }
  ],
  meetings: [
    {id:'m1',courseId:'tdl001',day:1,start:'08:30',end:'10:15',location:null,mode:'online'},
    {id:'m2',courseId:'ait001',day:1,start:'10:30',end:'12:15',location:null,mode:'online'},
    {id:'m3',courseId:'bpr701',day:1,start:'13:30',end:'17:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m4',courseId:'ing001',day:2,start:'08:30',end:'10:15',location:null,mode:'online'},
    {id:'m5',courseId:'bpr231',day:2,start:'10:30',end:'12:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m6',courseId:'bpr231',day:2,start:'13:30',end:'14:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m7',courseId:'bpr710',day:2,start:'14:30',end:'17:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m8',courseId:'bpr722',day:3,start:'11:30',end:'12:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m9',courseId:'bpr722',day:3,start:'13:30',end:'14:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m10',courseId:'bpr232',day:4,start:'08:30',end:'11:15',location:'ED-K1-20',mode:'in-person'},
    {id:'m11',courseId:'bpr722',day:5,start:'09:30',end:'11:15',location:'ED-K1-20',mode:'in-person'}
  ],
  attendance: [
    {courseId:'bpr231',missed:3,allowed:8,total:30,records:[{date:'2026-10-13',hours:2,note:'Yoklama kaydı'},{date:'2026-11-03',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'bpr722',missed:1,allowed:8,total:30,records:[{date:'2026-11-11',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'bpr701',missed:7,allowed:8,total:30,records:[{date:'2026-10-05',hours:4,note:'Yoklama kaydı'},{date:'2026-11-09',hours:3,note:'Yoklama kaydı'}]},
    {courseId:'bpr710',missed:5,allowed:8,total:30,records:[{date:'2026-10-20',hours:3,note:'Yoklama kaydı'},{date:'2026-11-17',hours:2,note:'Yoklama kaydı'}]},
    {courseId:'bpr232',missed:0,allowed:8,total:30,records:[]},
    {courseId:'ing001',missed:1,allowed:6,total:24,records:[{date:'2026-11-10',hours:1,note:'Yoklama kaydı'}]},
    {courseId:'tdl001',missed:0,allowed:6,total:24,records:[]},
    {courseId:'ait001',missed:2,allowed:6,total:24,records:[{date:'2026-10-26',hours:2,note:'Yoklama kaydı'}]}
  ],
  grades: [
    {courseId:'bpr231',periodId:'2026-guz',score:86,letter:'BA',points:3.5,publishedAt:'2026-11-18'},
    {courseId:'bpr722',periodId:'2026-guz',score:92,letter:'AA',points:4,publishedAt:'2026-11-16'},
    {courseId:'bpr701',periodId:'2026-guz',score:74,letter:'BB',points:3,publishedAt:'2026-11-14'},
    {courseId:'bpr710',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null},
    {courseId:'bpr232',periodId:'2026-guz',score:78,letter:'BB',points:3,publishedAt:'2026-11-12'},
    {courseId:'ing001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null},
    {courseId:'tdl001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null},
    {courseId:'ait001',periodId:'2026-guz',score:null,letter:null,points:null,publishedAt:null},
    {courseId:'bpr112',periodId:'2025-bahar',score:84,letter:'BA',points:3.5,publishedAt:'2026-06-21'},
    {courseId:'bpr113',periodId:'2025-bahar',score:90,letter:'AA',points:4,publishedAt:'2026-06-21'},
    {courseId:'mat001',periodId:'2025-guz',score:80,letter:'AA',points:4,publishedAt:'2026-01-20'},
    {courseId:'wtt001',periodId:'2025-guz',score:94,letter:'AA',points:4,publishedAt:'2026-01-20'}
  ],
  exams: [
    {id:'e1',courseId:'bpr231',title:'Final',date:'2026-12-08',start:'10:00',end:'11:00',location:'B-204'},
    {id:'e2',courseId:'bpr232',title:'Final',date:'2026-12-11',start:'13:30',end:'14:30',location:'B-101'},
    {id:'e3',courseId:'bpr701',title:'Final',date:'2026-12-15',start:'09:00',end:'10:00',location:'Bilgisayar Lab. 2'},
    {id:'e4',courseId:'bpr710',title:'Proje sunumu',date:'2026-12-18',start:'11:00',end:'12:00',location:null}
  ],
  announcements: [
    {id:'a1',title:'Final sınav takvimi yayımlandı',body:'Güz dönemi final tarihlerinizi Sınavlar sayfasından inceleyebilirsiniz.',date:'2026-11-20',important:true},
    {id:'a2',title:'Ders kayıt kontrolü',body:'Ders kayıtlarınızı öğrenci bilgi sisteminden doğrulamanız önerilir.',date:'2026-11-15',important:false}
  ]
}

export const mockProvider: AcademicProvider = { async getSnapshot() { return snapshotSchema.parse(demo) } }
