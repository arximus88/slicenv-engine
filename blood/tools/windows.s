# SPDX-License-Identifier: AGPL-3.0-or-later
# What code for the MSVC ABI expects from its C runtime and MinGW-w64 lacks.
# __chkstk touches each page of a new stack frame of RAX bytes, keeping every register.
.text
.globl __chkstk
.globl ___chkstk_ms
__chkstk:
___chkstk_ms:
    pushq %rcx
    pushq %rax
    leaq 24(%rsp), %rcx
1:  cmpq $4096, %rax
    jb 2f
    subq $4096, %rcx
    testq %rcx, (%rcx)
    subq $4096, %rax
    jmp 1b
2:  subq %rax, %rcx
    testq %rcx, (%rcx)
    popq %rax
    popq %rcx
    retq
.data
.globl _fltused
_fltused:
    .long 0x9875
