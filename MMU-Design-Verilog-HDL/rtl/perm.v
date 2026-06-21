// rtl/perm.v
// Memory Management Unit - Access Permission Checker (Combinational)
// Supports R/W/X page attributes, User/Supervisor safety-critical separation

module perm_check(
  input  wire        priv,          // active privilege level (0: User mode, 1: Supervisor mode)
  input  wire        acc_load,      // read operation or memory load
  input  wire        acc_store,     // write operation or memory store
  input  wire        acc_ifetch,    // instruction fetch operation
  
  // PTE attributes from translation match
  input  wire        pV,            // Valid page bit
  input  wire        pR,            // Read permission flag
  input  wire        pW,            // Write permission flag
  input  wire        pX,            // Execute permission flag
  input  wire        pU,            // User page flag (1: User access permitted, 0: Supervisor only)
  
  // Output status
  output wire        allow,         // 1 if access conforms to permissions and is allowed
  output wire        pfault,        // Page permission standard fault
  output wire        xfault         // Instruction Execution/Fetch fault
);

  // User-mode check:
  // If in User mode (~priv), we can only access user-mode pages (pU == 1).
  // If in Supervisor mode (priv), we can access supervisor-mode pages (pU == 0). Let's make it standard:
  // Supervisor can access supervisor pages (pU==0), and user pages (pU==1).
  wire user_ok = (~priv) ? (pU == 1'b1) : 1'b1;

  // Single access permission checks
  wire r_ok = acc_load   ? (pR & user_ok) : 1'b1;
  wire w_ok = acc_store  ? (pW & user_ok) : 1'b1;
  wire x_ok = acc_ifetch ? (pX & user_ok) : 1'b1;

  // Translation allowance
  assign allow  = pV & r_ok & w_ok & x_ok;

  // Fault signals
  // Pf_fault triggers when page is valid (pV==1) and user matches, but the operation lacks direct read or write permission.
  assign pfault = pV & user_ok & ((acc_load  & ~pR) | (acc_store & ~pW));
  
  // Xfault is reserved for instruction execute permission failures.
  assign xfault = pV & user_ok & (acc_ifetch & ~pX);

endmodule
