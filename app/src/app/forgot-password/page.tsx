export default function ForgotPasswordPage() {
  return (
    <div style={{ minHeight:'100vh', display:'flex', alignItems:'center', justifyContent:'center', background:'linear-gradient(135deg,#0f2a0a,#1a3a14)', fontFamily:'sans-serif' }}>
      <div style={{ background:'#fff', borderRadius:'16px', padding:'48px', width:'400px', boxShadow:'0 20px 60px rgba(0,0,0,0.3)', textAlign:'center' }}>
        <div style={{ width:'56px', height:'56px', borderRadius:'50%', background:'rgba(118,147,60,0.1)', display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 20px', fontSize:'24px' }}>🔑</div>
        <h1 style={{ fontSize:'20px', fontWeight:700, color:'#1a1a1a', margin:'0 0 10px' }}>Forgot Password?</h1>
        <p style={{ fontSize:'14px', color:'var(--text-muted)', lineHeight:'1.6', margin:'0 0 24px' }}>
          Password resets are managed by your administrator. Please contact:
        </p>
        <div style={{ background:'#f5f5f0', borderRadius:'10px', padding:'16px', marginBottom:'28px' }}>
          <div style={{ fontSize:'13px', color:'var(--text-muted)', marginBottom:'4px' }}>Admin email</div>
          <a href="mailto:info@zalbasireppm.com" style={{ fontSize:'15px', fontWeight:600, color:'#1E3D1A', textDecoration:'none' }}>
            info@zalbasireppm.com
          </a>
        </div>
        <p style={{ fontSize:'12px', color:'var(--text-muted)', margin:'0 0 24px' }}>
          Your admin can set a new password for your account from the Admin Panel.
        </p>
        <a href="/login" style={{ display:'block', padding:'11px', background:'#2D5A27', color:'#fff', borderRadius:'8px', fontWeight:600, fontSize:'14px', textDecoration:'none' }}>
          ← Back to Login
        </a>
      </div>
    </div>
  )
}
